import { listSeminars } from "../../server/seminars/list.server";
import { siteZone } from "../../server/time/time.server";
import { settingsContext } from "../context";
import { pageTitle } from "../title";
import type { Route } from "./+types/list";

export const meta: Route.MetaFunction = ({ matches }) => pageTitle("Seminars", matches);

export async function loader({ context }: Route.LoaderArgs) {
  return { seminars: await listSeminars(siteZone(context.get(settingsContext).timezone)) };
}

export default function List({ loaderData }: Route.ComponentProps) {
  const { seminars } = loaderData;
  return (
    <>
      <h1>Upcoming seminars</h1>
      {seminars.length === 0 ? (
        <p>There are no seminars planned at the moment.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Time</th>
              <th>Seminar</th>
              <th>Room</th>
              <th>Places</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {seminars.map((s) => (
              <tr key={s.number}>
                <td>{s.date}</td>
                <td>{s.time}</td>
                <td>{s.title}</td>
                <td>{s.room}</td>
                <td>{s.full ? "Full" : `${s.placesLeft} left`}</td>
                <td>
                  <a href={`/seminars/${s.number}`}>Sign up</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
