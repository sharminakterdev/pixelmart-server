export const isOptionalHttpUrl = (value) => {
  if (typeof value !== "string") return false;
  if (!value.trim()) return true;

  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};
