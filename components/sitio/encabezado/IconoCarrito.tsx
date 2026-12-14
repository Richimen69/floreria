"use client";

import Link from "next/link";
import { useCarrito } from "@/lib/carrito";

export function IconoCarrito() {
  const { items } = useCarrito();
  const total = items.reduce((suma, i) => suma + i.cantidad, 0);

  return (
    <Link
      href="/carrito"
      aria-label={total > 0 ? `Carrito, ${total} artículo(s)` : "Carrito"}
      className="relative flex h-10 w-10 items-center justify-center rounded-full border border-borde text-texto transition-colors hover:border-primario hover:text-primario sobre-portada:border-white/60 sobre-portada:bg-white/10 sobre-portada:text-white sobre-portada:hover:bg-white/20"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
        aria-hidden
      >
        <path d="M3 4h2l2.5 11h10L20 7H6" />
        <circle cx="9" cy="19.5" r="1.5" />
        <circle cx="17" cy="19.5" r="1.5" />
      </svg>
      {total > 0 && (
        <span
          key={total}
          className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primario px-1 text-[11px] font-semibold text-sobre-primario motion-safe:animate-salto"
        >
          {total}
        </span>
      )}
    </Link>
  );
}
