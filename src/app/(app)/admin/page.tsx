import { redirect } from "next/navigation";

/** Admin opens on Users, its only section. */
export default function AdminPage() {
	redirect("/admin/users");
}
