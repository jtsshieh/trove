"use client";

import { Backpack, File, HandSoap, Plug } from "@phosphor-icons/react";
import { Layers } from "lucide-react";
import type { ReactNode } from "react";

import { EssentialKind } from "@/generated/prisma/enums";
import { imageSrc } from "@/lib/images";

import type { EssentialItemCatalog } from "../[tripId]/_data/essential-catalog";
import { resolveEssentialItem } from "../[tripId]/_data/essential-item";
import type { EssentialGroupWithItems } from "./_data/api";
import { DeleteTemplateGroupDialog, EditTemplateGroupDialog } from "./template-group-dialogs";

const KINDS: { kind: EssentialKind; label: string; icon: ReactNode }[] = [
	{ kind: EssentialKind.Bathroom, label: "Bathroom", icon: <HandSoap weight="bold" /> },
	{ kind: EssentialKind.Electronic, label: "Electronics", icon: <Plug weight="bold" /> },
	{ kind: EssentialKind.Document, label: "Documents", icon: <File weight="bold" /> },
	{ kind: EssentialKind.Gear, label: "Gear", icon: <Backpack weight="bold" /> },
];

export function TemplatesList({ groups, catalog }: { groups: EssentialGroupWithItems[]; catalog: EssentialItemCatalog }) {
	if (groups.length === 0) {
		return (
			<div className="card-surface animate-rise mx-auto mt-10 flex max-w-sm flex-col items-center gap-3 rounded-2xl px-6 py-10 text-center">
				<span className="app-glyph text-brand flex size-12 items-center justify-center rounded-2xl">
					<Layers className="size-6" />
				</span>
				<h2 className="text-title">No templates yet</h2>
				<p className="text-body text-muted-foreground">Bundle the toiletries, chargers, documents and gear you always bring, then import them into any trip.</p>
			</div>
		);
	}

	return (
		<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{groups.map((group, i) => {
				const items = group.items.map(resolveEssentialItem);
				const kinds = KINDS.map((k) => ({ ...k, count: items.filter((it) => it.kind === k.kind).length })).filter((k) => k.count > 0);
				return (
					<article
						key={group.id}
						className="app-card animate-rise group/tpl flex flex-col gap-3 rounded-2xl p-4"
						style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
					>
						<header className="flex items-start gap-2">
							<div className="flex min-w-0 flex-1 flex-col gap-1">
								<h2 className="text-heading truncate">{group.name}</h2>
								<p className="text-meta text-muted-foreground flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
									{kinds.length === 0
										? "Empty"
										: kinds.map((k) => (
												<span key={k.kind} className="inline-flex items-center gap-1 [&_svg]:size-3.5 [&_svg]:text-brand">
													{k.icon}
													{k.count} {k.label.toLowerCase()}
												</span>
											))}
								</p>
							</div>
							<div className="hover-hover:opacity-0 hover-hover:group-hover/tpl:opacity-100 transition-opacity duration-(--dur-fast) focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100">
								<DeleteTemplateGroupDialog group={group} />
							</div>
						</header>
						{items.length > 0 && (
							<ul className="flex flex-wrap gap-1.5">
								{items.map((item, j) => (
									<li
										key={group.items[j].id}
										className="bg-brand/[0.06] text-label flex max-w-full min-w-0 items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-0.5"
									>
										<span className="bg-card text-brand flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full [&_svg]:size-3.5">
											{item.imageKey ? (
												// eslint-disable-next-line @next/next/no-img-element
												<img src={imageSrc(item.imageKey)} alt="" loading="lazy" className="size-full object-cover" />
											) : (
												KINDS.find((k) => k.kind === item.kind)?.icon
											)}
										</span>
										<span className="truncate">{item.name}</span>
									</li>
								))}
							</ul>
						)}
						<div className="mt-auto flex justify-end pt-1">
							<EditTemplateGroupDialog group={group} catalog={catalog} />
						</div>
					</article>
				);
			})}
		</div>
	);
}
