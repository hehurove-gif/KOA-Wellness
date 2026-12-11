-- Conferencias: ponente y modalidad (el tipo interno 'platica' se muestra como "Conferencia").
ALTER TABLE posts ADD COLUMN speaker TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN modality TEXT NOT NULL DEFAULT ''; -- '', presencial, en_linea, hibrida
-- Acceso con Google: "sub" es el identificador estable de la cuenta de Google.
ALTER TABLE users ADD COLUMN google_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users (google_sub) WHERE google_sub IS NOT NULL;
