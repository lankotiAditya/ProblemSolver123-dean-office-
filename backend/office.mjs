import { check, integer, mutate } from "./db.mjs";
import {
  officeData,
  accountBalances,
  putFile,
  categories,
  requestTypes,
} from "./office-data.mjs";
const editable = ["Received", "Needs information", "Ready for Dean"];
const text = (value, label, max = 2000) => {
  check(
    typeof value === "string" &&
      value.trim().length > 0 &&
      value.trim().length <= max,
    `${label} is required (up to ${max} characters).`,
  );
  return value.trim();
};
function event(db, r, action, note, status = r.status) {
  db.prepare(
    "INSERT INTO office_events(request_id,action,note,from_status,to_status,created_at) VALUES(?,?,?,?,?,?)",
  ).run(r.id, action, note, r.status, status, new Date().toISOString());
  db.prepare("UPDATE office_requests SET status=? WHERE id=?").run(
    status,
    r.id,
  );
}
export function officeChange(db, term, expected, action, id, data) {
  return mutate(
    db,
    term,
    expected,
    "office-" + action,
    "Office register updated",
    () => {
      if (action === "intake") {
        check(requestTypes.includes(data.type), "Choose a request type.");
        const unit = integer(Number(data.unitId), "Office unit");
        check(
          db.prepare("SELECT id FROM office_units WHERE id=?").get(unit),
          "Office unit not found.",
        );
        check(
          ["Email", "Hard copy", "Portal"].includes(data.source),
          "Choose the source.",
        );
        const amount = integer(Number(data.amount), "Amount", 0, 100000000);
        const faculty = data.facultyId
          ? db
              .prepare("SELECT * FROM faculty WHERE id=?")
              .get(integer(Number(data.facultyId), "Faculty"))
          : null;
        if (data.facultyId) check(faculty, "Faculty no longer exists.");
        const account = data.accountId
          ? db
              .prepare("SELECT * FROM seed_accounts WHERE id=?")
              .get(integer(Number(data.accountId), "Seed account"))
          : null;
        if (data.type === "Seed-money reimbursement")
          check(
            account &&
              faculty &&
              account.faculty_id === faculty.id &&
              amount > 0,
            "Select the faculty member and their seed account, and enter a positive amount.",
          );
        else
          check(
            !account,
            "Seed accounts are available for seed-money reimbursements.",
          );
        const required =
          data.type === "Seed-money reimbursement"
            ? ["IOM", "Bill", "Payment proof"]
            : data.type === "Books and resources"
              ? ["Request letter"]
              : ["IOM"];
        check(
          !data.additionalRequired || Array.isArray(data.additionalRequired),
          "Additional documents must be a list.",
        );
        for (const c of data.additionalRequired ?? []) {
          check(
            categories.includes(c) && c !== "Signed copy",
            "Unknown document category.",
          );
          if (!required.includes(c)) required.push(c);
        }
        const due = text(data.dueOn, "Due date", 10);
        check(
          /^\d{4}-\d{2}-\d{2}$/.test(due) &&
            Number.isFinite(Date.parse(due)) &&
            new Date(due).toISOString().slice(0, 10) === due,
          "Enter a valid due date.",
        );
        const subject = text(data.subject, "Subject", 180),
          requester = faculty?.name ?? text(data.requester, "Requester", 120),
          reference = text(
            data.sourceReference,
            "Email or physical file reference",
            240,
          );
        const email = data.emailText
          ? text(data.emailText, "Email body", 10000)
          : "";
        check(
          !email || data.source === "Email",
          "An email body requires Email as the source.",
        );
        const code = `REG-${String(db.prepare("SELECT coalesce(max(id),0)+1 n FROM office_requests").get().n).padStart(4, "0")}`;
        const now = new Date().toISOString();
        const result = db
          .prepare(
            `INSERT INTO office_requests(code,term_id,unit_id,type,requester_name,faculty_id,seed_account_id,amount,subject,description,source,source_reference,due_on,created_at,status,director_required,paper_signature_required,required_categories) VALUES(${Array(18).fill("?")})`,
          )
          .run(
            code,
            term,
            unit,
            data.type,
            requester,
            faculty?.id ?? null,
            account?.id ?? null,
            amount,
            subject,
            String(data.description ?? "").slice(0, 2000),
            data.source,
            reference,
            due,
            now,
            "Received",
            Number(data.directorRequired === true),
            Number(data.paperSignature === true),
            JSON.stringify(required),
          );
        const requestId = Number(result.lastInsertRowid);
        if (email) {
          const fid = putFile(
            db,
            Buffer.from(email).toString("base64"),
            "text/plain",
          );
          db.prepare(
            "INSERT INTO office_documents(request_id,category,file_id,filename,version,uploaded_at) VALUES(?,?,?,?,1,?)",
          ).run(requestId, "Request letter", fid, "email-body.txt", now);
        }
        event(
          db,
          { id: requestId, status: "Received" },
          "Registered",
          `Received via ${data.source}. ${reference}`,
        );
        return { requestId };
      }
      if (action === "account") {
        const f = db
          .prepare("SELECT * FROM faculty WHERE id=?")
          .get(integer(Number(data.facultyId), "Faculty"));
        check(f, "Faculty not found.", 404);
        check(
          !db
            .prepare("SELECT id FROM seed_accounts WHERE faculty_id=?")
            .get(f.id),
          "This faculty member already has a seed account.",
        );
        const amount = integer(Number(data.amount), "Allotment", 0, 100000000);
        db.prepare(
          "INSERT INTO seed_accounts(faculty_id,owner_name,funding_year,allotted) VALUES(?,?,?,?)",
        ).run(f.id, f.name, "2026–27", amount);
        return {};
      }
      if (action === "allot") {
        const account = db
          .prepare("SELECT * FROM seed_accounts WHERE id=?")
          .get(id);
        check(account, "Seed account not found.", 404);
        const amount = integer(Number(data.amount), "Allotment", 0, 100000000),
          balance = accountBalances(db).find((a) => a.id === id);
        check(
          amount >= balance.spent + balance.committed,
          "Allotment cannot fall below spent and committed funds.",
        );
        db.prepare("UPDATE seed_accounts SET allotted=? WHERE id=?").run(
          amount,
          id,
        );
        return {};
      }
      const r = officeData(db, term).requests.find((r) => r.id === id);
      check(r, "Request not found in this term.", 404);
      const note =
        typeof data.note === "string" ? data.note.trim().slice(0, 2000) : "";
      const ready = () =>
        check(
          r.blockers.length === 0,
          `Resolve first: ${r.blockers.join("; ")}.`,
        );
      if (action === "upload") {
        check(
          editable.includes(r.status) ||
            (data.category === "Signed copy" && r.status === "Approved"),
          "Return the request to the office before changing documents.",
        );
        check(
          categories.includes(data.category),
          "Choose a valid document category.",
        );
        const filename = text(data.filename, "Filename", 180);
        check(
          !/[\r\n/\\]/.test(filename),
          "Use a filename without path separators.",
        );
        check(
          typeof data.content === "string" &&
            /^[A-Za-z0-9+/]*={0,2}$/.test(data.content),
          "Invalid file encoding.",
        );
        const bytes = Buffer.from(data.content, "base64");
        check(
          bytes.length > 0 && bytes.length <= 5 * 1024 * 1024,
          "Choose a file between 1 byte and 5 MB.",
        );
        const mime = data.mime;
        check(
          [
            "application/pdf",
            "image/png",
            "image/jpeg",
            "text/plain",
            "message/rfc822",
          ].includes(mime),
          "Use PDF, PNG, JPG, plain text or EML.",
        );
        check(
          (mime === "application/pdf" &&
            bytes.subarray(0, 5).toString() === "%PDF-") ||
            (mime === "image/png" &&
              bytes
                .subarray(0, 8)
                .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
            (mime === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216) ||
            ((mime === "text/plain" || mime === "message/rfc822") &&
              !bytes.includes(0)),
          "File content does not match its declared format.",
        );
        let prior = null;
        if (data.replaceId) {
          prior = r.documents.find(
            (d) =>
              d.id === data.replaceId &&
              d.current &&
              d.category === data.category,
          );
          check(prior, "The document changed. Select the current version.");
          db.prepare("UPDATE office_documents SET current=0 WHERE id=?").run(
            prior.id,
          );
        }
        const fid = putFile(db, data.content, mime);
        db.prepare(
          "INSERT INTO office_documents(request_id,category,file_id,filename,version,replaces_id,uploaded_at) VALUES(?,?,?,?,?,?,?)",
        ).run(
          id,
          data.category,
          fid,
          filename,
          prior ? prior.version + 1 : 1,
          prior?.id ?? null,
          new Date().toISOString(),
        );
        event(
          db,
          r,
          "Document added",
          `${data.category}: ${filename}${prior ? " · replaces version " + prior.version : ""}`,
          r.status === "Ready for Dean" ? "Received" : r.status,
        );
        return {};
      }
      if (action === "check") {
        check(
          editable.includes(r.status) || r.status === "Approved",
          "Documents cannot be checked at this stage.",
        );
        const d = r.documents.find(
          (d) => d.id === data.documentId && d.current,
        );
        check(d, "Current document not found.");
        check(
          editable.includes(r.status) || d.category === "Signed copy",
          "Only the signed copy can be checked after approval.",
        );
        db.prepare("UPDATE office_documents SET checked=? WHERE id=?").run(
          d.checked ? 0 : 1,
          d.id,
        );
        event(
          db,
          r,
          d.checked ? "Document check removed" : "Document checked",
          d.filename,
          r.status === "Ready for Dean" ? "Received" : r.status,
        );
        return {};
      }
      const allowed = {
        file: ["Approved", "Signed"],
        ready: editable,
        approve: ["Ready for Dean"],
        director: ["Ready for Dean"],
        directorApprove: ["With Director"],
        directorReturn: ["With Director"],
        signature: ["Approved"],
        finance: ["Approved", "Signed"],
        purchase: ["Approved", "Signed"],
        complete: ["With Finance", "With Purchase"],
        return: [
          "Received",
          "Needs information",
          "Ready for Dean",
          "Approved",
          "Signed",
          "With Finance",
          "With Purchase",
        ],
        decline: [
          "Received",
          "Needs information",
          "Ready for Dean",
          "Approved",
        ],
      };
      check(
        allowed[action]?.includes(r.status),
        "This action is unavailable at the current stage.",
      );
      if (
        [
          "return",
          "director",
          "directorReturn",
          "decline",
          "complete",
          "directorApprove",
          "signature",
          "finance",
          "purchase",
          "approve",
          "file",
        ].includes(action)
      )
        text(note, "Decision note or reference");
      let status = r.status;
      if (
        [
          "ready",
          "approve",
          "director",
          "directorApprove",
          "signature",
          "finance",
          "purchase",
        ].includes(action)
      )
        ready();
      if (action === "ready") status = "Ready for Dean";
      if (action === "director") {
        check(!r.director_approved, "Director approval is already recorded.");
        db.prepare(
          "UPDATE office_requests SET director_required=1 WHERE id=?",
        ).run(id);
        status = "With Director";
      }
      if (action === "directorApprove") {
        db.prepare(
          "UPDATE office_requests SET director_approved=1 WHERE id=?",
        ).run(id);
        status = "Ready for Dean";
      }
      if (action === "directorReturn") {
        db.prepare(
          "UPDATE office_requests SET director_approved=0 WHERE id=?",
        ).run(id);
        status = "Needs information";
      }
      if (action === "approve") {
        check(
          !r.director_required || r.director_approved,
          "Record Director approval first.",
        );
        status = "Approved";
      }
      if (action === "signature") {
        check(
          r.documents.some(
            (d) => d.current && d.checked && d.category === "Signed copy",
          ),
          "Upload and check the signed copy first.",
        );
        status = "Signed";
      }
      if (["finance", "purchase"].includes(action)) {
        check(
          !r.paper_signature_required || r.status === "Signed",
          "Record the signature with a checked signed copy first.",
        );
        check(
          action === "finance"
            ? r.type === "Seed-money reimbursement"
            : r.type !== "Seed-money reimbursement",
          "Choose the correct receiving office.",
        );
        status = action === "finance" ? "With Finance" : "With Purchase";
      }
      if (action === "return") {
        status = "Needs information";
        db.prepare(
          "UPDATE office_requests SET director_approved=0 WHERE id=?",
        ).run(id);
      }
      if (action === "decline") status = "Declined";
      if (action === "file") {
        check(
          r.type === "General IOM",
          "Only general IOMs can be filed directly.",
        );
        check(
          !r.paper_signature_required || r.status === "Signed",
          "Record the paper signature first.",
        );
        status = "Completed";
      }
      if (action === "complete") {
        if (r.seed_account_id) {
          check(
            r.status === "With Finance",
            "Seed reimbursement must be routed through Finance.",
          );
          db.prepare(
            "INSERT INTO seed_ledger(account_id,request_id,amount,reference,created_at) VALUES(?,?,?,?,?)",
          ).run(
            r.seed_account_id,
            id,
            r.amount,
            note,
            new Date().toISOString(),
          );
        }
        status = "Completed";
      }
      event(
        db,
        r,
        {
          ready: "Ready for Dean",
          approve: "Dean approval recorded",
          director: "Forwarded to Director",
          directorApprove: "Director approval recorded",
          directorReturn: "Returned by Director",
          signature: "Paper signature recorded",
          finance: "Forwarded to Finance",
          purchase: "Forwarded to Purchase",
          complete: "Completion recorded",
          file: "Approved file returned to branch",
          return: "Documents requested",
          decline: "Declined",
        }[action],
        note || "Supporting documents checked by the office.",
        status,
      );
      return {};
    },
  );
}
