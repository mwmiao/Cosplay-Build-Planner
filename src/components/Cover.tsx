/** A project's picture, or fabric swatches with its initial when it has none. */
export function Cover({ src, name, className = "" }: { src?: string | null; name: string; className?: string }) {
  if (src) return <img src={src} alt="" loading="lazy" decoding="async" className={`object-cover ${className}`} />;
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
