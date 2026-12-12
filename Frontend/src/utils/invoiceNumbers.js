// Invoice numbers are unique per business. Each invoice claims
// users/{uid}/invoiceNumbers/{key} in the same transaction that writes it;
// firestore.rules refuses an invoice whose number is not claimed by it, and a
// claim can never be changed or deleted. Keep the key in step with
// numberKey() in firestore.rules ("/" becomes "_").
export function invoiceNumberKey(invoiceNumber) {
  return String(invoiceNumber).replace(/\//g, "_");
}

export class DuplicateInvoiceNumberError extends Error {
  constructor(invoiceNumber) {
    super(`Invoice number ${invoiceNumber} is already used. Refresh the page to get the next number, or choose another.`);
    this.invoiceNumber = invoiceNumber;
  }
}
