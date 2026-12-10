"use client";

import { useSuspenseQuery } from "@tanstack/react-query";

import { templatesQueryOptions } from "./_data/queries";
import { TemplatesBoard } from "./templates-board";

/** The templates board, reading groups + catalog from the dehydrated cache. */
export function TemplatesContent() {
	const { data } = useSuspenseQuery(templatesQueryOptions);
	return <TemplatesBoard templates={data.groups} catalog={data.catalog} bottles={data.bottles} />;
}
