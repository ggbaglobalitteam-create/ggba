export function isIdentityDocument(documentId: string, name: string) {
  return documentId !== "submitted-form-pdf" &&
    /passport|identity|national[\s_-]*id|sponsor[\s_-]*id|\bid[\s_-]*card\b|\baadhaar?\b/i.test(`${documentId} ${name}`);
}

export function expiryStatus(date: string, today = new Date().toISOString().slice(0, 10)) {
  return date < today ? "Expired" : date === today ? "Expires today" : "Not expired";
}
