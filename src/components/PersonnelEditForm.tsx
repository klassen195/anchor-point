"use client";

import { useState, useTransition } from "react";
import { updatePersonnelProfile, setPersonnelActive, deletePersonnelMember } from "@/app/personnel/actions";
import type { Location } from "@/lib/locations-types";
import type {
  PersonnelCertification,
  PersonnelCertificationSection,
  PersonnelDocument,
  PersonnelEmsClearanceLogEntry,
  PersonnelEmsLicense,
  PersonnelNote,
  PersonnelProfile,
  PersonnelQualification,
  PersonnelRecognition,
  PersonnelLanguage,
  PersonnelShift,
  PersonnelTaskbook,
  PersonnelTaskbookPrerequisiteCheck,
  PersonnelTrainingProgram,
} from "@/lib/personnel-types";
import {
  effectiveRankPromotedOn,
  isRankOnProbation,
  normalizeSwingUpRanks,
  parseFamilyKids,
  personnelDisplayName,
  rankShowsPromotionDate,
  serializeFamilyKids,
  type FamilyKidInput,
} from "@/lib/personnel-types";
import { personnelShiftsForSchedule } from "@/lib/shift-schedule";
import { useShiftHelpers } from "@/components/ShiftScheduleProvider";
import type { Profile } from "@/lib/training-lms-types";
import type { PermissionLevel } from "@/lib/permission-levels-types";
import { profilePermissionLevelIds } from "@/lib/permission-levels";
import type { EmsClearanceLevel } from "@/lib/ems-clearance-levels-types";
import type { EmsLevel } from "@/lib/ems-levels-types";
import type { Qualification } from "@/lib/qualifications-types";
import { fireRanks, swingUpRanks } from "@/lib/labels";
import {
  rankBehavior,
  swingUpRanksFromCatalog,
  type PersonnelRank,
} from "@/lib/ranks-types";
import {
  formatPostalCodeInput,
  formatStateInput,
  parsePostalAddress,
  serializePostalAddress,
  type PostalAddress,
} from "@/lib/address";
import { formatPhoneInput } from "@/lib/phone";
import { PersonnelCertificationsPanel } from "@/components/PersonnelCertificationsPanel";
import { PersonnelDocumentsPanel } from "@/components/PersonnelDocumentsPanel";
import { PersonnelEmsPanel } from "@/components/PersonnelEmsPanel";
import {
  PersonnelFileLayout,
  type PersonnelFileSection,
} from "@/components/PersonnelFileLayout";
import { PersonnelNotesPanel } from "@/components/PersonnelNotesPanel";
import { PersonnelQualificationsPanel } from "@/components/PersonnelQualificationsPanel";
import { PersonnelRecognitionsPanel } from "@/components/PersonnelRecognitionsPanel";
import { PersonnelLanguagesPanel } from "@/components/PersonnelLanguagesPanel";
import { PersonnelTaskbooksPanel } from "@/components/PersonnelTaskbooksPanel";
import type { TaskbookTypeWithPrerequisites } from "@/lib/taskbook-types";
import type { RecognitionAward } from "@/lib/recognition-awards-types";
import { PersonnelTrainingPanel } from "@/components/PersonnelTrainingPanel";
import { PermissionLevelPicker } from "@/components/PermissionLevelPicker";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { FieldLabel } from "@/components/ui/Field";
import { Input, Select, Textarea } from "@/components/ui/Input";

export function PersonnelEditForm({
  person,
  viewerId,
  locations,
  supervisors,
  certifications,
  certificationSections = [],
  emsLicenses = [],
  emsClearanceLog = [],
  emsLevelCatalog = [],
  emsClearanceCatalog = [],
  rankCatalog = [],
  qualifications = [],
  qualificationCatalog = [],
  documents,
  notes,
  taskbooks,
  taskbookCatalog = [],
  prerequisiteChecks = [],
  recognitions = [],
  awardCatalog = [],
  languages = [],
  programs,
  allPrograms,
  ytdHours,
  ytdYear,
  permissionLevels,
  pdipEnabled = false,
  canVerifyLanguages = false,
  asAdminEditor = true,
  usesShifts = true,
}: {
  person: PersonnelProfile;
  viewerId: string;
  locations: Location[];
  supervisors: Profile[];
  certifications: PersonnelCertification[];
  certificationSections?: PersonnelCertificationSection[];
  emsLicenses?: PersonnelEmsLicense[];
  emsClearanceLog?: PersonnelEmsClearanceLogEntry[];
  emsLevelCatalog?: EmsLevel[];
  emsClearanceCatalog?: EmsClearanceLevel[];
  rankCatalog?: PersonnelRank[];
  qualifications?: PersonnelQualification[];
  qualificationCatalog?: Qualification[];
  documents: PersonnelDocument[];
  notes: PersonnelNote[];
  taskbooks: PersonnelTaskbook[];
  taskbookCatalog?: TaskbookTypeWithPrerequisites[];
  prerequisiteChecks?: PersonnelTaskbookPrerequisiteCheck[];
  recognitions?: PersonnelRecognition[];
  awardCatalog?: RecognitionAward[];
  languages?: PersonnelLanguage[];
  programs: PersonnelTrainingProgram[];
  allPrograms: { id: string; title: string; status: string }[];
  ytdHours: number;
  ytdYear: number;
  permissionLevels: PermissionLevel[];
  pdipEnabled?: boolean;
  canVerifyLanguages?: boolean;
  /** Full admin editor (work, security, credentials). Self editors only get demographics + languages. */
  asAdminEditor?: boolean;
  /** Career-fire platoon shifts / swing-up. Off for SAR volunteer orgs. */
  usesShifts?: boolean;
}) {
  const { config, labelForPersonnelShift } = useShiftHelpers();
  const shiftOptions = personnelShiftsForSchedule(config);
  const [firstName, setFirstName] = useState(person.first_name ?? "");
  const [lastName, setLastName] = useState(person.last_name ?? "");
  const [rank, setRank] = useState(person.rank ?? "");
  const [useTitle, setUseTitle] = useState(() => Boolean(person.job_title?.trim()));
  const [jobTitle, setJobTitle] = useState(person.job_title ?? "");
  const [swingUp, setSwingUp] = useState<string[]>(() => normalizeSwingUpRanks(person.swing_up));
  const [rankPromotedOn, setRankPromotedOn] = useState(
    () => effectiveRankPromotedOn(person.rank, person.rank_promoted_on, person.hire_date, rankCatalog) ?? ""
  );
  const [employeeNumber, setEmployeeNumber] = useState(person.employee_number ?? "");
  const [phone, setPhone] = useState(() => formatPhoneInput(person.phone ?? ""));
  const [hireDate, setHireDate] = useState(person.hire_date ?? "");
  const [shift, setShift] = useState<PersonnelShift | "">(person.shift ?? "");
  const [homeAddress, setHomeAddress] = useState<PostalAddress>(() =>
    parsePostalAddress(person.home_address)
  );
  const [emergencyContacts, setEmergencyContacts] = useState(person.emergency_contacts ?? "");
  const [hrInfo, setHrInfo] = useState(person.hr_info ?? "");
  const [anniversary, setAnniversary] = useState(person.anniversary ?? "");
  const [spouseName, setSpouseName] = useState(person.spouse_name ?? "");
  const [spouseBirthday, setSpouseBirthday] = useState(person.spouse_birthday ?? "");
  const [kids, setKids] = useState<FamilyKidInput[]>(() => {
    const parsed = parseFamilyKids(person.kids_birthdays);
    return parsed.length > 0 ? parsed : [{ name: "", birthday: "" }];
  });
  const [primaryLocationId, setPrimaryLocationId] = useState(person.primary_location_id ?? "");
  const [supervisorId, setSupervisorId] = useState(person.supervisor_id ?? "");
  const [mentorId, setMentorId] = useState(person.mentor_id ?? "");
  const [permissionLevelIds, setPermissionLevelIds] = useState(() =>
    profilePermissionLevelIds(person)
  );
  const [isAdmin, setIsAdmin] = useState(person.is_admin);
  const [pending, startTransition] = useTransition();
  const [accountPending, startAccountTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);

  const isSelf = viewerId === person.id;
  const isActive = person.is_active !== false;

  const catalogRankNames =
    rankCatalog.length > 0
      ? rankCatalog.filter((row) => row.is_active).map((row) => row.name)
      : [...fireRanks];
  const rankOptions =
    person.rank && !catalogRankNames.includes(person.rank)
      ? [...catalogRankNames, person.rank]
      : catalogRankNames;
  const swingUpOptions =
    rankCatalog.length > 0 ? swingUpRanksFromCatalog(rankCatalog) : [...swingUpRanks];
  const currentRankBehavior = rankBehavior(rank, rankCatalog);

  function saveProfile() {
    setError(null);
    startTransition(async () => {
      try {
        if (asAdminEditor && permissionLevelIds.length === 0) {
          setError("Assign at least one permission level.");
          return;
        }
        await updatePersonnelProfile({
          userId: person.id,
          firstName,
          lastName,
          rank: rank || null,
          jobTitle: useTitle ? jobTitle || null : null,
          swingUp: usesShifts ? swingUp : [],
          rankPromotedOn: effectiveRankPromotedOn(rank, rankPromotedOn || null, hireDate || null, rankCatalog),
          employeeNumber: employeeNumber || null,
          phone: phone ? formatPhoneInput(phone) || null : null,
          hireDate: hireDate || null,
          shift: usesShifts ? shift || null : null,
          homeAddress: serializePostalAddress(homeAddress),
          emergencyContacts: emergencyContacts || null,
          hrInfo: hrInfo || null,
          anniversary: anniversary || null,
          spouseName: spouseName || null,
          spouseBirthday: spouseBirthday || null,
          kidsBirthdays: serializeFamilyKids(kids),
          primaryLocationId: primaryLocationId || null,
          supervisorId: supervisorId || null,
          mentorId: mentorId || null,
          permissionLevelIds,
          isAdmin,
          section: typeof window !== "undefined" ? window.location.hash.replace(/^#/, "") : null,
        });
      } catch (err) {
        if (
          err &&
          typeof err === "object" &&
          "digest" in err &&
          String((err as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
        ) {
          throw err;
        }
        setError(err instanceof Error ? err.message : "Failed to save");
      }
    });
  }

  function runAccountAction(action: () => Promise<void>, confirmMessage: string) {
    if (!window.confirm(confirmMessage)) return;
    setAccountError(null);
    startAccountTransition(async () => {
      try {
        await action();
      } catch (err) {
        if (
          err &&
          typeof err === "object" &&
          "digest" in err &&
          String((err as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
        ) {
          throw err;
        }
        setAccountError(err instanceof Error ? err.message : "Account action failed");
      }
    });
  }

  function renderSaveBar() {
    return (
      <div className="space-y-3 border-t pt-4">
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <Button type="button" disabled={pending} onClick={saveProfile}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    );
  }

  const sections: PersonnelFileSection[] = [
    {
      id: "demographics",
      label: "Demographics",
      content: (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input id="email" value={person.email ?? "—"} readOnly className="bg-muted" />
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="firstName">First name</FieldLabel>
                <Input
                  id="firstName"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  autoComplete="given-name"
                />
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="lastName">Last name</FieldLabel>
                <Input
                  id="lastName"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  autoComplete="family-name"
                />
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="phone">Phone</FieldLabel>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="(123) 456-7890"
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <FieldLabel htmlFor="addressLine1">Home address</FieldLabel>
                <div className="grid gap-3 sm:grid-cols-6">
                  <Input
                    id="addressLine1"
                    className="sm:col-span-6"
                    autoComplete="address-line1"
                    placeholder="Street address"
                    value={homeAddress.line1}
                    onChange={(e) =>
                      setHomeAddress((current) => ({ ...current, line1: e.target.value }))
                    }
                  />
                  <Input
                    id="addressLine2"
                    className="sm:col-span-6"
                    autoComplete="address-line2"
                    placeholder="Apt, suite, etc. (optional)"
                    value={homeAddress.line2}
                    onChange={(e) =>
                      setHomeAddress((current) => ({ ...current, line2: e.target.value }))
                    }
                  />
                  <Input
                    id="addressCity"
                    className="sm:col-span-3"
                    autoComplete="address-level2"
                    placeholder="City"
                    value={homeAddress.city}
                    onChange={(e) =>
                      setHomeAddress((current) => ({ ...current, city: e.target.value }))
                    }
                  />
                  <Input
                    id="addressState"
                    className="sm:col-span-1"
                    autoComplete="address-level1"
                    placeholder="ST"
                    maxLength={2}
                    value={homeAddress.state}
                    onChange={(e) =>
                      setHomeAddress((current) => ({
                        ...current,
                        state: formatStateInput(e.target.value),
                      }))
                    }
                  />
                  <Input
                    id="addressPostalCode"
                    className="sm:col-span-2"
                    autoComplete="postal-code"
                    placeholder="ZIP"
                    inputMode="numeric"
                    value={homeAddress.postalCode}
                    onChange={(e) =>
                      setHomeAddress((current) => ({
                        ...current,
                        postalCode: formatPostalCodeInput(e.target.value),
                      }))
                    }
                  />
                </div>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <FieldLabel htmlFor="emergencyContacts">Emergency contact(s)</FieldLabel>
                <Textarea
                  id="emergencyContacts"
                  rows={3}
                  placeholder="Name, relationship, phone…"
                  value={emergencyContacts}
                  onChange={(e) => setEmergencyContacts(e.target.value)}
                />
              </div>
              {asAdminEditor ? (
                <div className="space-y-2 sm:col-span-2">
                  <FieldLabel htmlFor="hrInfo">HR info</FieldLabel>
                  <Textarea
                    id="hrInfo"
                    rows={3}
                    value={hrInfo}
                    onChange={(e) => setHrInfo(e.target.value)}
                  />
                </div>
              ) : null}
            </div>
            <div className="space-y-4 border-t pt-4">
              <p className="text-sm font-medium">Languages spoken</p>
              <PersonnelLanguagesPanel
                profileId={person.id}
                languages={languages}
                canManage
                canVerify={canVerifyLanguages}
                pdipEnabled={pdipEnabled}
              />
            </div>
            <div className="space-y-4 border-t pt-4">
              <p className="text-sm font-medium">Family</p>
              <div className="grid max-w-xl gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <FieldLabel htmlFor="spouseName">Spouse name</FieldLabel>
                  <Input
                    id="spouseName"
                    value={spouseName}
                    onChange={(e) => setSpouseName(e.target.value)}
                    autoComplete="off"
                  />
                </div>
                <div className="space-y-2">
                  <FieldLabel htmlFor="spouseBirthday">Spouse birthday</FieldLabel>
                  <Input
                    id="spouseBirthday"
                    type="date"
                    value={spouseBirthday}
                    onChange={(e) => setSpouseBirthday(e.target.value)}
                    className="w-full max-w-[11rem]"
                  />
                </div>
                <div className="space-y-2">
                  <FieldLabel htmlFor="anniversary">Anniversary</FieldLabel>
                  <Input
                    id="anniversary"
                    type="date"
                    value={anniversary}
                    onChange={(e) => setAnniversary(e.target.value)}
                    className="w-full max-w-[11rem]"
                  />
                </div>
                <div className="space-y-3 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <FieldLabel>Children</FieldLabel>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setKids((prev) => [...prev, { name: "", birthday: "" }])}
                    >
                      Add child
                    </Button>
                  </div>
                  <ul className="space-y-2">
                    {kids.map((kid, index) => (
                      <li
                        key={index}
                        className="grid max-w-xl gap-2 sm:grid-cols-[minmax(0,14rem)_11rem_auto] sm:items-end"
                      >
                        <div className="space-y-1.5">
                          <FieldLabel htmlFor={`child-name-${index}`}>Name</FieldLabel>
                          <Input
                            id={`child-name-${index}`}
                            value={kid.name}
                            onChange={(e) => {
                              const value = e.target.value;
                              setKids((prev) =>
                                prev.map((row, i) => (i === index ? { ...row, name: value } : row))
                              );
                            }}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <FieldLabel htmlFor={`child-birthday-${index}`}>Birthday</FieldLabel>
                          <Input
                            id={`child-birthday-${index}`}
                            type="date"
                            value={kid.birthday}
                            onChange={(e) => {
                              const value = e.target.value;
                              setKids((prev) =>
                                prev.map((row, i) =>
                                  i === index ? { ...row, birthday: value } : row
                                )
                              );
                            }}
                          />
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={kids.length <= 1 && !kid.name && !kid.birthday}
                          onClick={() => {
                            setKids((prev) => {
                              const next = prev.filter((_, i) => i !== index);
                              return next.length > 0 ? next : [{ name: "", birthday: "" }];
                            });
                          }}
                        >
                          Remove
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            {renderSaveBar()}
          </CardContent>
        </Card>
      ),
    },
    {
      id: "work",
      label: "Work",
      content: (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <FieldLabel htmlFor="rank">Rank</FieldLabel>
                  <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border"
                      checked={useTitle}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setUseTitle(checked);
                        if (!checked) setJobTitle("");
                      }}
                    />
                    Title
                  </label>
                </div>
                <Select
                  id="rank"
                  value={rank}
                  onChange={(e) => {
                    const next = e.target.value;
                    const nextBehavior = rankBehavior(next, rankCatalog);
                    setRank(next);
                    if (!next || nextBehavior.title_only) {
                      setRankPromotedOn("");
                    } else if (next === "Firefighter") {
                      setRankPromotedOn(hireDate);
                    } else if (next !== (person.rank ?? "")) {
                      const today = new Date().toISOString().slice(0, 10);
                      setRankPromotedOn(today);
                    }
                  }}
                >
                  <option value="">Not set</option>
                  {rankOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </Select>
                {!currentRankBehavior.no_probation &&
                isRankOnProbation(
                  rank,
                  effectiveRankPromotedOn(rank, rankPromotedOn || null, hireDate || null, rankCatalog)
                ) ? (
                  <p className="text-xs text-amber-800">On probation (first year in rank)</p>
                ) : null}
              </div>
              {useTitle ? (
                <div className="space-y-2">
                  <FieldLabel htmlFor="jobTitle">Title</FieldLabel>
                  <Input
                    id="jobTitle"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g. Training, Operations, HR Manager"
                  />
                </div>
              ) : null}
              {usesShifts ? (
                <div className="space-y-2 sm:col-span-2">
                  <FieldLabel>Swing up</FieldLabel>
                  <p className="text-xs text-muted-foreground">
                    Select every rank this person is qualified to work above their promoted rank.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {swingUpOptions.map((option) => {
                      const checked = swingUp.includes(option);
                      return (
                        <label
                          key={option}
                          className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm"
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border"
                            checked={checked}
                            onChange={(e) => {
                              setSwingUp((prev) =>
                                e.target.checked
                                  ? [...prev, option]
                                  : prev.filter((r) => r !== option)
                              );
                            }}
                          />
                          {option}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              {rankShowsPromotionDate(rank, rankCatalog) && !currentRankBehavior.title_only ? (
                <div className="space-y-2">
                  <FieldLabel htmlFor="rankPromotedOn">Promoted to this rank</FieldLabel>
                  <Input
                    id="rankPromotedOn"
                    type="date"
                    value={rankPromotedOn}
                    onChange={(e) => setRankPromotedOn(e.target.value)}
                    disabled={!rank}
                  />
                </div>
              ) : null}
              {usesShifts ? (
                <div className="space-y-2">
                  <FieldLabel htmlFor="shift">Shift</FieldLabel>
                  <Select
                    id="shift"
                    value={shift}
                    onChange={(e) => setShift(e.target.value as PersonnelShift | "")}
                  >
                    <option value="">Not set</option>
                    {shiftOptions.map((option) => (
                      <option key={option} value={option}>
                        {labelForPersonnelShift(option)}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
              <div className="space-y-2">
                <FieldLabel htmlFor="employeeNumber">Employee number</FieldLabel>
                <Input
                  id="employeeNumber"
                  value={employeeNumber}
                  onChange={(e) => setEmployeeNumber(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="hireDate">Hire date</FieldLabel>
                  <Input
                    id="hireDate"
                    type="date"
                    value={hireDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setHireDate(next);
                      if (rank === "Firefighter") setRankPromotedOn(next);
                    }}
                  />
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="location">
                  {usesShifts ? "Primary station / location" : "Primary base / location"}
                </FieldLabel>
                <Select
                  id="location"
                  value={primaryLocationId}
                  onChange={(e) => setPrimaryLocationId(e.target.value)}
                >
                  <option value="">Not set</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="supervisor">Supervisor</FieldLabel>
                <Select
                  id="supervisor"
                  value={supervisorId}
                  onChange={(e) => setSupervisorId(e.target.value)}
                >
                  <option value="">Not set</option>
                  {supervisors
                    .filter((s) => s.id !== person.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {personnelDisplayName(s)}
                      </option>
                    ))}
                </Select>
                <p className="text-xs text-muted-foreground">
                  {usesShifts
                    ? "Captains are assigned here. Battalion Chiefs automatically supervise everyone on their shift."
                    : "Assign a team lead or mentor as the direct supervisor when needed."}
                </p>
              </div>
              <div className="space-y-2">
                <FieldLabel htmlFor="mentor">Mentor</FieldLabel>
                <Select
                  id="mentor"
                  value={mentorId}
                  onChange={(e) => setMentorId(e.target.value)}
                >
                  <option value="">Not set</option>
                  {supervisors
                    .filter((s) => s.id !== person.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {personnelDisplayName(s)}
                      </option>
                    ))}
                </Select>
                <p className="text-xs text-muted-foreground">
                  Mentors can view Programs progress and use the supervisor dashboard for this
                  person.
                </p>
              </div>
            </div>
            {renderSaveBar()}
          </CardContent>
        </Card>
      ),
    },
    {
      id: "ems",
      label: "EMS",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelEmsPanel
              profileId={person.id}
              licenses={emsLicenses}
              licenseCatalog={emsLevelCatalog}
              clearanceCatalog={emsClearanceCatalog}
              clearedLevelId={person.ems_cleared_level_id}
              clearedLevel={person.ems_cleared_level}
              clearanceLog={emsClearanceLog}
              canManage
              canEditLog
            />
          </CardContent>
        </Card>
      ),
    },
    {
      id: "certifications",
      label: "Certifications",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelCertificationsPanel
              profileId={person.id}
              certifications={certifications}
              sections={certificationSections}
              canManage
              canOrganize
              pdipEnabled={pdipEnabled}
            />
          </CardContent>
        </Card>
      ),
    },
    {
      id: "qualifications",
      label: "Qualifications",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelQualificationsPanel
              profileId={person.id}
              qualifications={qualifications}
              catalog={qualificationCatalog}
              canManage
            />
          </CardContent>
        </Card>
      ),
    },
    ...(rank
      ? [
          {
            id: "taskbooks" as const,
            label: "Taskbooks",
            content: (
              <PersonnelTaskbooksPanel
                profileId={person.id}
                taskbooks={taskbooks}
                catalog={taskbookCatalog}
                prerequisiteChecks={prerequisiteChecks}
                canRequest={false}
                canCheckPrerequisites={viewerId === person.id}
                canDecide
                canIssue
                hasSupervisor={Boolean(person.supervisor_id)}
                pdipEnabled={pdipEnabled}
              />
            ),
          },
        ]
      : []),
    {
      id: "recognitions",
      label: "Recognitions",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelRecognitionsPanel
              profileId={person.id}
              recognitions={recognitions}
              awardCatalog={awardCatalog}
              canManage
            />
          </CardContent>
        </Card>
      ),
    },
    {
      id: "security",
      label: "Security",
      content: (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="space-y-4">
              <PermissionLevelPicker
                levels={permissionLevels}
                selectedIds={permissionLevelIds}
                onChange={setPermissionLevelIds}
                disabled={pending}
              />
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 rounded border"
                  checked={isAdmin}
                  onChange={(e) => setIsAdmin(e.target.checked)}
                />
                <span>
                  <span className="font-medium">System admin</span>
                  <span className="mt-0.5 block text-muted-foreground">
                    Full access to users, locations, checklists, and inventory management.
                  </span>
                </span>
              </label>
            </div>
            {renderSaveBar()}

            <div className="space-y-3 border-t pt-4">
              <div>
                <p className="text-sm font-medium">Account status</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {isActive
                    ? "This account can sign in and appears in active personnel pickers."
                    : "This account is deactivated. They cannot sign in until reactivated."}
                </p>
              </div>
              {isSelf ? (
                <p className="text-sm text-muted-foreground">
                  You cannot deactivate or delete your own account.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {isActive ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={accountPending}
                      onClick={() =>
                        runAccountAction(
                          () =>
                            setPersonnelActive({
                              userId: person.id,
                              isActive: false,
                              section: window.location.hash.replace(/^#/, "") || null,
                            }),
                          `Deactivate ${personnelDisplayName(person)}? They will be signed out and cannot log in until reactivated.`
                        )
                      }
                    >
                      {accountPending ? "Working…" : "Deactivate account"}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={accountPending}
                      onClick={() =>
                        runAccountAction(
                          () =>
                            setPersonnelActive({
                              userId: person.id,
                              isActive: true,
                              section: window.location.hash.replace(/^#/, "") || null,
                            }),
                          `Reactivate ${personnelDisplayName(person)}?`
                        )
                      }
                    >
                      {accountPending ? "Working…" : "Reactivate account"}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={accountPending}
                    className="border-destructive text-destructive hover:bg-destructive/10"
                    onClick={() =>
                      runAccountAction(
                        () => deletePersonnelMember({ userId: person.id }),
                        `Permanently delete ${personnelDisplayName(person)}? This cannot be undone. Prefer deactivate if they have training or maintenance history.`
                      )
                    }
                  >
                    {accountPending ? "Working…" : "Delete permanently"}
                  </Button>
                </div>
              )}
              {accountError ? <p className="text-sm text-red-700">{accountError}</p> : null}
            </div>
          </CardContent>
        </Card>
      ),
    },
    {
      id: "training",
      label: "Training",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelTrainingPanel
              profileId={person.id}
              programs={programs}
              allPrograms={allPrograms}
              canManage
              ytdHours={ytdHours}
              ytdYear={ytdYear}
            />
          </CardContent>
        </Card>
      ),
    },
    {
      id: "documents",
      label: "Documents",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelDocumentsPanel profileId={person.id} documents={documents} canManage />
          </CardContent>
        </Card>
      ),
    },
    {
      id: "notes",
      label: "Notes",
      content: (
        <Card>
          <CardContent className="pt-6">
            <PersonnelNotesPanel profileId={person.id} notes={notes} canManage />
          </CardContent>
        </Card>
      ),
    },
  ];

  const visibleSections = asAdminEditor
    ? sections
    : sections.filter((section) => section.id === "demographics");

  return <PersonnelFileLayout sections={visibleSections} />;
}
