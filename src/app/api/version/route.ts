import { NextResponse } from "next/server";

/** The commit this build came from (GIT_SHA is baked in by the CI image build). */
export function GET() {
	return NextResponse.json({ sha: process.env.GIT_SHA ?? "dev" });
}
