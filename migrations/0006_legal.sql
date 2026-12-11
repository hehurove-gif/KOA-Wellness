-- Constancia de aceptación de Términos y Aviso de privacidad (fecha y versión del texto aceptado).
ALTER TABLE users ADD COLUMN terms_accepted_at TEXT;
ALTER TABLE users ADD COLUMN terms_version TEXT;
