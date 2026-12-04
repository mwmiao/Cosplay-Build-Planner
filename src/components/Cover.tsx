/** A project's picture, or fabric swatches with its initial when it has none. */
export function Cover({
  src,
  name,
  className = "",
  focus,
}: {
  src?: string | null;
  name: string;
  className?: string;
  /** Point of the picture (percent) that stays in view when cropped */
  focus?: { x: number | null; y: number | null };
}) {
  // By default a little above the middle, which keeps faces in tall photos.
  const objectPosition = `${focus?.x ?? 50}% ${focus?.y ?? 30}%`;
  if (src) return <img src={src} alt="" loading="lazy" decoding="async" className={`object-cover ${className}`} style={{ objectPosition }} />;
  // The same name always gets the same arrangement of colours.
  const n = [...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 4;
  return (
    <span aria-hidden="true" data-swatch={n} className={`swatches ${className}`}>
      <span />
      <span />
      <span />
      <b>{name.slice(0, 1).toUpperCase()}</b>
    </span>
  );
}
