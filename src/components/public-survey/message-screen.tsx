import MessageCard from "./message-card";
import SurveyHeader from "./survey-header";

interface MessageScreenProps {
  message: string;
  title?: string | null;
}

/** A whole page with one message (link not valid, survey closed…). */
export default function MessageScreen({ message, title }: MessageScreenProps) {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-3 px-4 py-6 sm:py-10">
      <SurveyHeader title={title} />
      <MessageCard message={message} />
    </main>
  );
}
