/** Shows the first container image and how many more there are. */
export function ImageNames({ images }: { images: string[] }) {
  if (images.length === 0) return "-";
  return (
    <span title={images.join("\n")}>
      {images[0]}
      {images.length > 1 && ` +${images.length - 1}`}
    </span>
  );
}
