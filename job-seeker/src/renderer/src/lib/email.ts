// Small helpers shared by the Inbox and the dashboard's email summary

// "Acme Careers <jobs@acme.com>" → "Acme Careers"
export function senderName(from: string): string {
  return from.replace(/<.*>/, '').replace(/"/g, '').trim() || from
}

// Link that opens one email in Gmail in your normal browser
export function gmailLink(gmailId: string): string {
  return `https://mail.google.com/mail/u/0/#all/${gmailId}`
}
