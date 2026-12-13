export interface Document {
  title: string;
  body: string;
}
export interface Answer {
  thread: string;
  query: string;
  answer: string;
  sources: string[];
  status: string;
  app: string;
}
export interface IngestionApp {
  read(): AsyncIterable<Document>;
}
export interface InterfaceApp {
  start(
    ask: (question: string, thread?: string) => Promise<Answer>,
  ): Promise<void>;
}

export class Deskbook {
  constructor(
    private origin: string,
    private token: string,
  ) {}
  private async post<T>(path: string, body: unknown): Promise<T> {
    const response = await fetch(new URL("/api/" + path, this.origin), {
      method: "POST",
      headers: {
        Authorization: "Bearer " + this.token,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw Error("Deskbook returned HTTP " + response.status);
    return response.json() as Promise<T>;
  }
  async ingest(plugin: IngestionApp) {
    let count = 0;
    for await (const { title, body } of plugin.read()) {
      await this.post("documents", { title, body });
      count++;
    }
    return count;
  }
  ask(query: string, thread?: string) {
    return this.post<Answer>("query", { query, thread });
  }
  connect(plugin: InterfaceApp) {
    return plugin.start(this.ask.bind(this));
  }
  revoke() {
    return this.post("logout", {});
  }
}
