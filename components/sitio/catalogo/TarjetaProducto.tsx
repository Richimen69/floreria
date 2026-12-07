import { ImagenCarga } from "@/components/sitio/comun/ImagenCarga";
import { formatearPrecio } from "@/lib/utils";
import type { ProductoPublico } from "@/server/consultas/catalogo/catalogo";
import Link from "next/link";
import { fechaCorta } from "@/lib/fechas";
import { BotonAgregar } from "@/components/sitio/catalogo/BotonAgregar";
import { AmpliarFotos } from "@/components/sitio/catalogo/AmpliarFotos";
import { ViewTransition } from "react";

export function TarjetaProducto({
  producto,
  destacado = false,
  conTransicion = false,
}: {
  producto: ProductoPublico;
  destacado?: boolean;
  conTransicion?: boolean;
}) {
  const imagen = producto.imagenes[0];
  const enOferta = producto.enOferta;

  const foto = imagen && (
    <ImagenCarga
      src={imagen}
      alt={producto.nombre}
      fill
      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
      className={`object-cover transition-transform duration-500 group-hover:scale-105 ${!producto.sePuedePedir ? "opacity-60 grayscale" : ""}`}
    />
  );

  return (
    <article className="group flex flex-col overflow-hidden rounded-tarjeta border border-borde bg-superficie transition-shadow hover:shadow-md">
      <div className="relative">
      <Link
        href={`/producto/${producto.slug}`}
        className="relative block aspect-square overflow-hidden bg-primario-suave"
      >
        {conTransicion && foto ? (
          <ViewTransition
            name={`foto-producto-${producto.id}`}
            share="foto-producto"
          >
            {foto}
          </ViewTransition>
        ) : (
          foto
        )}
        <div className="absolute top-2 left-2 flex flex-wrap gap-1.5">
          {destacado && (
            <span className="rounded-full bg-acento px-2.5 py-1 text-[11px] font-semibold text-sobre-acento">
              Top
            </span>
          )}
          {enOferta && producto.sePuedePedir && (
            <span className="rounded-full bg-primario px-2.5 py-1 text-[11px] font-semibold text-sobre-primario">
              Oferta
            </span>
          )}
          {!producto.sePuedePedir && (
            <span className="rounded-full bg-texto px-2.5 py-1 text-[11px] font-semibold text-fondo">
              {producto.sinExistencias ? "Sin existencias" : "Agotado hoy"}
            </span>
          )}
        </div>
      </Link>
      {/* Fuera del enlace: la lupa abre el visor, la foto sigue llevando al producto */}
      <AmpliarFotos imagenes={producto.imagenes} nombre={producto.nombre} />
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        <h3 className="text-sm font-medium leading-snug text-texto sm:text-base">
          <Link
            href={`/producto/${producto.slug}`}
            className="hover:text-primario"
          >
            {producto.nombre}
          </Link>
        </h3>
        <div className="mt-auto flex items-baseline gap-2 pt-1">
          <span className="font-semibold text-primario">
            {formatearPrecio(producto.precioActualCentavos)}
          </span>
          {enOferta && (
            <span className="text-xs text-texto-suave line-through">
              {formatearPrecio(producto.precioCentavos)}
            </span>
          )}
        </div>
        {enOferta && producto.ofertaHasta && (
          <p className="text-xs text-acento">
            Oferta para entregas hasta el {fechaCorta(producto.ofertaHasta)}
          </p>
        )}
        {producto.diasAnticipacion > 0 && producto.sePuedePedir && (
          <p className="text-xs text-texto-suave">
            Pídelo con {producto.diasAnticipacion} día(s) de anticipación
          </p>
        )}
        <BotonAgregar
          productoId={producto.id}
          disponible={producto.sePuedePedir}
          textoNoDisponible={producto.sinExistencias ? 'Sin existencias' : 'No disponible'}
          eligeDiseno={producto.eligeDiseno}
          slug={producto.slug}
        />
      </div>
    </article>
  );
}
