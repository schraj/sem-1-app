// What the booking page shows (signup.php:70-89 at cd6344d), shared by the page (GET /seminars/<number>) and the
// result of a submission (POST /bookings): the seminar's details in every state, then the result, the closed
// message or the form.
import { Form } from "react-router";
import type { SeminarDetails } from "../server/booking/booking.server";

export type BookingView =
  | { kind: "closed"; seminar: SeminarDetails }
  | { kind: "open"; seminar: SeminarDetails; name: string; closeHour: number; message?: string }
  | { kind: "booked"; seminar: SeminarDetails; email: string; mailSent: boolean };

/** The description with its line breaks kept, as PHP's nl2br() shows it. */
function Description({ text }: { text: string }) {
  const lines = text.split(/\r\n|\n\r|\n|\r/);
  return (
    <p>
      {lines.map((line, i) => (
        <span key={i}>
          {i > 0 && <br />}
          {line}
        </span>
      ))}
    </p>
  );
}

const BackToList = () => (
  <p>
    <a href="/">Back to the list</a>
  </p>
);

export function BookingPage({ view }: { view: BookingView }) {
  const { seminar } = view;
  return (
    <>
      <h1>{seminar.title}</h1>
      <p>
        {seminar.date} at {seminar.time}, {seminar.room}
      </p>
      {/* Legacy shows no description when it is empty or "0" (PHP reads "0" as false). */}
      {seminar.description !== "" && seminar.description !== "0" && <Description text={seminar.description} />}
      {view.kind === "booked" && (
        <>
          {/* Legacy says the confirmation was sent whatever happened (B-11); the owner asked that a failed send be said
              (#197, D-21). */}
          {view.mailSent ? (
            <p>Thank you, your place is booked. A confirmation has been sent to {view.email}.</p>
          ) : (
            <p>Thank you, your place is booked. The confirmation could not be sent to {view.email}.</p>
          )}
          <BackToList />
        </>
      )}
      {view.kind === "closed" && (
        <>
          <p>Sign-up for this seminar has closed.</p>
          <BackToList />
        </>
      )}
      {view.kind === "open" && (
        <>
          {view.message && <p>{view.message}</p>}
          <Form method="post" action="/bookings" reloadDocument>
            <input type="hidden" name="seminar" value={seminar.number} />
            <p>
              Name: <b>{view.name}</b>
            </p>
            <p>
              <label>
                Dietary needs (optional)
                <br />
                <textarea name="dietary" rows={3} cols={50} defaultValue="" />
              </label>
            </p>
            <p>
              <input type="submit" value="Sign up" />
            </p>
          </Form>
          <p>
            <small>Sign-up closes at {view.closeHour}:00 the day before.</small>
          </p>
        </>
      )}
    </>
  );
}
