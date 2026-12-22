import { createServer } from "node:http";

/** Stands in for Brevo: keeps the emails it gets, and gives back those for `?para=`. */
const mails = [];
createServer(async (request, response) => {
  if (request.method === "POST") {
    let body = "";
    for await (const part of request) body += part;
    mails.push(JSON.parse(body));
    response.writeHead(201).end("{}");
  } else {
    const to = new URL(request.url, "http://localhost").searchParams.get("para");
    response.end(JSON.stringify(mails.filter((mail) => mail.to[0].email === to)));
  }
}).listen(3212);
