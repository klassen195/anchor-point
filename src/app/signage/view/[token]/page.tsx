import { SignageKiosk } from "@/components/signage/SignageKiosk";
import { loadKioskByToken } from "@/lib/signage/kiosk";

export const dynamic = "force-dynamic";

export default async function SignageViewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const payload = await loadKioskByToken(token);

  if (!payload) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b1220] px-6 text-center text-[#e8eef8]">
        <div>
          <p className="text-3xl font-semibold">Display not found</p>
          <p className="mt-3 text-white/55">
            This BrightSign URL is invalid, rotated, or inactive.
          </p>
        </div>
      </div>
    );
  }

  return <SignageKiosk token={token} initial={payload} />;
}
