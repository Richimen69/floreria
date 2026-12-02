-- Custom SQL migration file, put your code below! --

-- 1. Guardar el tipo viejo y crear el nuevo
ALTER TYPE "estado_trabajo" RENAME TO "estado_trabajo_viejo";
CREATE TYPE "estado_trabajo" AS ENUM ('pendiente', 'proceso', 'en_ruta', 'reprogramacion', 'entregado', 'cancelado');

-- 2. Pasar cada pedido a su estado nuevo
ALTER TABLE "pedidos" ALTER COLUMN "estado_trabajo" DROP DEFAULT;
ALTER TABLE "pedidos" ALTER COLUMN "estado_trabajo" TYPE "estado_trabajo" USING (
  CASE "estado_trabajo"::text
    WHEN 'nuevo' THEN 'pendiente'
    WHEN 'preparando' THEN 'proceso'
    WHEN 'listo' THEN 'proceso'
    WHEN 'en_camino' THEN 'en_ruta'
    ELSE "estado_trabajo"::text
  END
)::"estado_trabajo";
ALTER TABLE "pedidos" ALTER COLUMN "estado_trabajo" SET DEFAULT 'pendiente';

-- 3. Quitar el tipo viejo
DROP TYPE "estado_trabajo_viejo";

-- 4. Que el historial use los nombres nuevos
UPDATE "pedido_eventos" SET "de" = CASE "de" WHEN 'nuevo' THEN 'pendiente' WHEN 'preparando' THEN 'proceso' WHEN 'listo' THEN 'proceso' WHEN 'en_camino' THEN 'en_ruta' ELSE "de" END
WHERE "de" IN ('nuevo', 'preparando', 'listo', 'en_camino');
UPDATE "pedido_eventos" SET "a" = CASE "a" WHEN 'nuevo' THEN 'pendiente' WHEN 'preparando' THEN 'proceso' WHEN 'listo' THEN 'proceso' WHEN 'en_camino' THEN 'en_ruta' ELSE "a" END
WHERE "a" IN ('nuevo', 'preparando', 'listo', 'en_camino');