/** A picture drawn on the spot (modelIcon.ts), so there is nothing here for an image service to optimise. */
// eslint-disable-next-line @next/next/no-img-element
export const Pic = ({ alt = "", ...p }: React.ImgHTMLAttributes<HTMLImageElement>) => <img alt={alt} draggable={false} {...p} />;
