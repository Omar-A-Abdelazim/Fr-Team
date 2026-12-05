/** The FR team mark: a 3D FR lying on a pile of cash, on a blue tile (rendered once to /brand/fr-logo.png). */
export function FrMark({ className, title }: { className?: string; title?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/fr-logo.png" alt={title ?? ""} width={512} height={512} className={className} draggable={false} />
  );
}
