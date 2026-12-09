"use client";

import { useQuery } from "@tanstack/react-query";
import { useId } from "react";

import { FormField, FormItem, FormLabel, FormMessage, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

import { containersQueryOptions } from "../containers/_data/queries";
import { luggageQueryOptions } from "../luggage/_data/queries";

/** The brands already used on luggage and containers, for the brand field's suggestions. */
function usePackingBrandNames(): string[] {
	const { data: luggage } = useQuery(luggageQueryOptions);
	const { data: containers } = useQuery(containersQueryOptions);
	const names = [...(luggage ?? []), ...(containers ?? [])].map((item) => item.brandName);
	return [...new Set(names.filter((b): b is string => !!b))].sort();
}

/** A free-form text field that saves null when cleared. */
function TextField({ form, name, label, placeholder, disabled }: { form: AppForm<any>; name: string; label: string; placeholder: string; disabled: boolean }) {
	return (
		<FormField
			control={form.control}
			name={name}
			render={({ field }) => (
				<FormItem className="flex flex-col">
					<FormLabel>{label}</FormLabel>
					<Input disabled={disabled} placeholder={placeholder} {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value || null)} />
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}

/** Brand and product line, side by side, like gear's: the brand suggests the ones already used. */
export function BrandLineFields({ form, disabled, placeholders }: { form: AppForm<any>; disabled: boolean; placeholders: { brand: string; line: string } }) {
	const brandNames = usePackingBrandNames();
	const brandListId = useId();
	return (
		<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
			<FormField
				control={form.control}
				name="brand"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Brand</FormLabel>
						{/* Free-form text + a datalist of the brands already used on packing gear. */}
						<Input disabled={disabled} placeholder={placeholders.brand} list={brandListId} {...field} value={field.value ?? ""} />
						<datalist id={brandListId}>
							{brandNames.map((brand) => (
								<option key={brand} value={brand}>
									{brand}
								</option>
							))}
						</datalist>
						<FormMessage />
					</FormItem>
				)}
			/>
			<TextField form={form} name="line" label="Line" placeholder={placeholders.line} disabled={disabled} />
		</div>
	);
}

export function ColorField({ form, disabled }: { form: AppForm<any>; disabled: boolean }) {
	return <TextField form={form} name="color" label="Color" placeholder="e.g. Black" disabled={disabled} />;
}
