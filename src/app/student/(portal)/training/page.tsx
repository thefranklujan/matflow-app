export const dynamic = "force-dynamic";

import { trainingHistory } from "./history";
import TrainingLogClient from "./TrainingLogClient";

export default async function TrainingLogPage() {
  const history = await trainingHistory();
  if (!history) return <p className="text-zinc-300">Only the student can view their private training log.</p>;
  return <TrainingLogClient initialHistory={history} />;
}
