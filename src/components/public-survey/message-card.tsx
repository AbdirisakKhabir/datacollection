import FormattedText from "@/components/surveys/formatted-text";

/** Card with one message: thank you, survey closed, link not valid… */
export default function MessageCard({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <section role="status" className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow-theme-xs">
      <p className="text-base whitespace-pre-line text-gray-800">
        <FormattedText text={message} />
      </p>
      {children}
    </section>
  );
}
