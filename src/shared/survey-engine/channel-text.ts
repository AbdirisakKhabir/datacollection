/**
 * Fixed respondent-facing wording used when rendering questions on SMS/USSD.
 * Always English; the question texts are in whatever language the author wrote.
 */
export interface ChannelText {
  replyOne: string;
  replyMany: string;
  replyText: string;
  replyNumber: string;
  replyRange: (min: number, max: number) => string;
  yes: string;
  no: string;
  more: string;
  back: string;
  addAnother: string;
  enterRange: (min: number, max: number) => string;
  retryChoice: (max: number) => string;
  retryRange: (min: number, max: number) => string;
  retryText: string;
  retryTooLong: (max: number) => string;
  skipHint: string;
  other: string;
  replyDate: string;
  replyTime: string;
  retryDate: string;
  retryTime: string;
}

const en: ChannelText = {
  replyOne: "Reply with one number.",
  replyMany: "Reply with numbers separated by commas, e.g. 1,3.",
  replyText: "Reply with your answer.",
  replyNumber: "Reply with a number.",
  replyRange: (min, max) => `Reply ${min}-${max}.`,
  yes: "Yes",
  no: "No",
  more: "More",
  back: "Back",
  addAnother: "Add another?",
  enterRange: (min, max) => `Enter ${min}-${max}`,
  retryChoice: (max) => `Please choose 1 to ${max}.`,
  retryRange: (min, max) => `Please enter a number from ${min} to ${max}.`,
  retryText: "Please type your answer.",
  retryTooLong: (max) => `Please keep your answer under ${max} characters.`,
  skipHint: "Send 0 to skip.",
  other: "Other",
  replyDate: "Reply with a date as DD/MM/YYYY.",
  replyTime: "Reply with a time as HH:MM.",
  retryDate: "Please send a date as DD/MM/YYYY, e.g. 25/12/2026.",
  retryTime: "Please send a time as HH:MM, e.g. 14:30.",
};

export function channelText(): ChannelText {
  return en;
}
