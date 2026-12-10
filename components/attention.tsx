import type { Issue } from "@/lib/usage";
import { DetailDialog } from "./detail-dialog";

export function Attention({
  issues,
  trend,
}: {
  issues: Issue[];
  trend: string | null;
}) {
  const groups = [
    {
      title: "Unusual Payments API record",
      types: ["case_variant", "multiple_service_day", "unusual_service_day"],
      text: "Two different records were reported on Oct 19. Verify the source identity before correcting attribution.",
    },
    {
      title: "Negative reported cost",
      types: ["negative_cost"],
      text: "Check whether the reported amount is a credit, adjustment, or source error.",
    },
    {
      title: "Missing response-time data",
      types: ["missing_latency"],
      text: "Latency was not reported. Request the missing measurements from the source.",
    },
    {
      title: "Missing service reporting",
      types: ["missing_coverage"],
      text: "Check the service/day export for missing coverage.",
    },
  ]
    .map((group) => ({
      ...group,
      evidence: issues.filter((issue) => group.types.includes(issue.type)),
    }))
    .filter((group) => group.evidence.length);
  return (
    <section className="panel attention" aria-labelledby="attention-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Review inbox</p>
          <h2 id="attention-heading">Needs attention</h2>
        </div>
        <span className="badge">
          {groups.length + (trend ? 1 : 0)}{" "}
          {groups.length + (trend ? 1 : 0) === 1 ? "case" : "cases"}
        </span>
      </div>
      {trend && (
        <div className="finding">
          <DetailDialog
            title="Search performance is worsening"
            triggerClass="finding-trigger"
            trigger={
              <>
                <strong>Search performance is worsening</strong>
                <span>Observed deterioration · investigate</span>
              </>
            }
          >
            <p>
              Response time and failed requests increased. Inspect recent
              changes and service behavior.
            </p>
            <p className="evidence">{trend}</p>
          </DetailDialog>
        </div>
      )}
      {groups.map((group) => (
        <div className="finding" key={group.title}>
          <DetailDialog
            title={group.title}
            triggerClass="finding-trigger"
            trigger={
              <>
                <strong>{group.title}</strong>
                <span>
                  {group.evidence.length}{" "}
                  {group.evidence.length === 1 ? "finding" : "findings"}
                </span>
              </>
            }
          >
            <p>{group.text}</p>
            <ul>
              {group.evidence.map((issue, index) => (
                <li key={index}>
                  <b>
                    {issue.service} · {issue.date}
                  </b>
                  <br />
                  {issue.message}
                  {issue.sourceIndex !== undefined && (
                    <small>Source row {issue.sourceIndex + 1}</small>
                  )}
                </li>
              ))}
            </ul>
          </DetailDialog>
        </div>
      ))}
      {!groups.length && !trend && (
        <p className="muted">No findings in this selection.</p>
      )}
    </section>
  );
}
