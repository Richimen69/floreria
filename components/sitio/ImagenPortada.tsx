import { getImageProps } from 'next/image'

type Props = { escritorio: string; movil: string | null }

export function ImagenPortada({ escritorio, movil }: Props) {
  const comun = { alt: '', sizes: '100vw', quality: 80, fetchPriority: 'high' as const, loading: 'eager' as const }

  const {
    props: { srcSet: srcEscritorio },
  } = getImageProps({ ...comun, src: escritorio, width: 1920, height: 1080 })

  const {
    props: { srcSet: srcMovil, ...resto },
  } = getImageProps({ ...comun, src: movil ?? escritorio, width: 1080, height: 1350 })

  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={srcEscritorio} />
      <source media="(max-width: 767px)" srcSet={srcMovil} />
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      <img {...resto} className="absolute inset-0 h-full w-full object-cover" />
    </picture>
  )
}