export type Shrink = (file: Blob, longest?: number) => Promise<Blob>;

export const shrink: Shrink = async (file) => file;
