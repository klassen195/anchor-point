import { loadCalloutRespondByToken } from "@/lib/callout-respond";
import { CalloutRespondForm } from "@/app/callouts/respond/[token]/CalloutRespondForm";

export const dynamic = "force-dynamic";

export default async function CalloutRespondPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const payload = await loadCalloutRespondByToken(token);

  return (
    <div className="mx-auto w-full max-w-md px-4 py-8">
      {payload ? (
        <CalloutRespondForm token={token} initial={payload} />
      ) : (
        <div className="rounded-lg border p-6 text-center">
          <h1 className="mb-2 text-xl font-semibold">Link not found</h1>
          <p className="text-sm text-muted-foreground">
            This callout link is invalid. Check the latest message from your team.
          </p>
        </div>
      )}
    </div>
  );
}
