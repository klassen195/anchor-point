import { EnrollInProgramButton } from "@/components/EnrollInProgramButton";

export function ProgramEnrollmentPanel({
  programId,
  moduleCount,
  enrolledCount,
}: {
  programId: string;
  moduleCount: number;
  enrolledCount: number;
}) {
  const fullyEnrolled = moduleCount > 0 && enrolledCount >= moduleCount;
  if (fullyEnrolled) return null;

  return (
    <div className="mb-8">
      <EnrollInProgramButton programId={programId} label="Enroll in program" />
    </div>
  );
}
