import Link from "next/link";
import type { ProgramTagDefinition } from "@/lib/program-tag-types";
import { Badge } from "@/components/ui/Badge";

export function ProgramCategoryFilters({
  catalog,
  basePath,
  activeTag,
}: {
  catalog: ProgramTagDefinition[];
  basePath: string;
  activeTag?: string;
}) {
  return (
    <div className="mb-8 flex flex-wrap gap-2">
      <Link href={basePath}>
        <Badge variant={!activeTag ? "default" : "outline"} className="cursor-pointer px-3 py-1.5">
          All
        </Badge>
      </Link>
      {catalog.map((tag) => (
        <Link key={tag.id} href={`${basePath}?tag=${tag.slug}`}>
          <Badge
            variant={activeTag === tag.slug || activeTag === tag.id ? "default" : "outline"}
            className="cursor-pointer px-3 py-1.5"
          >
            {tag.name}
          </Badge>
        </Link>
      ))}
    </div>
  );
}
