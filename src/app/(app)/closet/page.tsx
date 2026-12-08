import { redirect } from "next/navigation";

/** The closet opens on its Clothing tab; the tabs cover everything else. */
export default function ClosetPage() {
	redirect("/closet/clothing");
}
