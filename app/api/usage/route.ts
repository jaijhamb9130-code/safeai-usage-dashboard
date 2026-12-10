import { NextRequest, NextResponse } from "next/server";
import { summarize } from "@/lib/usage";
import { loadDataset } from "@/lib/load-usage";

export async function GET(request: NextRequest) {
  try {
    const dataset = await loadDataset();
    const requested = request.nextUrl.searchParams.get("service");
    const service = requested?.trim().toLowerCase() || "all";
    if (service !== "all" && !dataset.services.includes(service)) {
      return NextResponse.json({ error: "Unknown service filter.", validServices: dataset.services }, { status: 400 });
    }
    const data = service === "all" ? dataset.records : dataset.records.filter((row) => row.serviceKey === service);
    return NextResponse.json({ data, summary: summarize(data), dataQuality: dataset.quality, services: dataset.services, appliedFilters: { service } });
  } catch (error) {
    console.error("Unable to load usage dataset", error);
    return NextResponse.json({ error: "Unable to load usage data." }, { status: 500 });
  }
}
