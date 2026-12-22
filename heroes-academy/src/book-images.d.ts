// Textbook illustration assets (meeting 005): Metro resolves .webp as
// an asset module (number), fetched lazily when a lesson renders it.
declare module '*.webp' {
  const src: number;
  export default src;
}
