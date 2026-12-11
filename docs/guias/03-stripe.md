# 3. Pagos con Stripe

**Para qué:** cobrar boletos. El boleto solo se confirma cuando llega el webhook firmado de Stripe. No guardamos datos de tarjeta.

## Antes: cuenta y modo
1. Cuenta en stripe.com con datos del negocio verificados (para cobrar en vivo hace falta activar la cuenta).
2. Empieza en **modo prueba** (interruptor "Test mode"). Repite todo en modo vivo al final.

## Pasos
1. **Llave secreta:** Developers → API keys → *Secret key* (`sk_test_…`). Guárdala: `npx wrangler secret put STRIPE_SECRET_KEY`.
2. **Webhook:** Developers → Webhooks → *Add endpoint*.
   - URL: `https://koa-hub.com/wellness/api/stripe-webhook`
   - Eventos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`.
3. Copia el *Signing secret* (`whsec_…`): `npx wrangler secret put STRIPE_WEBHOOK_SECRET`.
4. Prueba: crea un evento de pago en el panel, inscríbete con otra cuenta y paga con la tarjeta `4242 4242 4242 4242` (cualquier fecha futura y CVC). El boleto debe aparecer en "Mis boletos" en segundos.
5. Revisa en el panel admin → *Actividad reciente*: no deben aparecer "Webhook con firma inválida".

## Pasar a vivo
Repite 1–3 con llaves `sk_live_…` y un webhook nuevo en modo vivo; sustituye los dos secretos. Haz una compra real pequeña y reembólsala desde Stripe (`charge.refunded` marca el boleto como reembolsado).

## Si algo falla
- Pagas y no aparece el boleto → el webhook no llega: revisa la URL, que los eventos estén marcados y el último intento en Developers → Webhooks.
- Firma inválida → `STRIPE_WEBHOOK_SECRET` no es el del endpoint correcto (cada endpoint tiene el suyo; el de prueba y el vivo son distintos).
- Reembolsos y devoluciones: el texto está en `terminos.html` (sección 5); ajústalo a tu política real.
