import type { Metadata } from "next";
import BrandApplyForm from "../../../components/BrandApplyForm";

export const metadata: Metadata = {
  title: "Become a Brand Partner | The Diamond Collective",
  description: "Apply to offer discounts, ambassador programs, or direct intros to college baseball players on The Diamond Collective.",
};

export default function BrandApplyPage() {
  return <BrandApplyForm />;
}
