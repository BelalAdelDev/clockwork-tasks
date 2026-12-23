// The card rendered in place of a ```clockwork-tasks code block. It proves the plugin recognised the block and
// shows what it understood (output, trigger, anchor, lists, last run) or what is wrong. Re-renders when the note is saved.

const { MarkdownRenderChild } = require("obsidian");

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

class TaskFileBlock extends MarkdownRenderChild {
  constructor(containerEl, plugin, sourcePath, source) {
    super(containerEl);
    this.plugin = plugin;
    this.sourcePath = sourcePath;
    this.source = source || "";
    this.timer = null;
  }

  onload() {
    this.render();
    this.registerEvent(
      this.plugin.app.vault.on("modify", (file) => {
        if (file.path !== this.sourcePath) return;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.render(), 400); // lists below the block may have changed
      })
    );
  }

  onunload() {
    clearTimeout(this.timer);
  }

  async render() {
    const { plugin, sourcePath, source } = this;
    const app = plugin.app;
    let model = null;
    let failure = "";
    try {
      const file = app.vault.getAbstractFileByPath(sourcePath);
      model = plugin.inspect(sourcePath, file ? await app.vault.cachedRead(file) : "");
    } catch (err) {
      failure = err.message;
    }

    const problems = model ? [...model.errors] : [failure || "Could not read this note"];
    const single = !!(model && model.settings.singleNote);
    const outputFound = single || !!(model && model.settings.output && app.vault.getAbstractFileByPath(model.settings.output));
    if (model && model.settings.output && !outputFound && !model.errors.length) {
      problems.push(`Output note not found: ${model.settings.output}`);
    }
    const bad = !model || model.errors.length > 0;
    const warn = !bad && (problems.length > 0 || (model && model.warnings.length > 0));

    const card = el("div", "cwt-card");
    const head = el("div", "cwt-head");
    head.appendChild(el("span", "cwt-title", "\u23F1 Clockwork Tasks"));
    head.appendChild(el("span", `cwt-badge ${bad ? "is-error" : warn ? "is-warn" : "is-ok"}`, bad ? "Needs attention" : warn ? "TaskFile \u00B7 check below" : "TaskFile \u2713"));
    card.appendChild(head);

    if (model) {
      const grid = el("div", "cwt-grid");
      const row = (label, valueNode) => {
        grid.appendChild(el("span", "cwt-label", label));
        grid.appendChild(valueNode);
      };
      const text = (value, cls) => el("span", cls || "cwt-value", value);

      // output (clickable)
      if (single) {
        row("Output", text(`this note \u00B7 generated tasks go under ${plugin.settings.tasksHeading.replace(/^#+\s*/, "")}`));
      } else if (model.settings.output) {
        const link = el("a", `cwt-value internal-link${outputFound ? "" : " is-missing"}`, model.settings.output.replace(/\.md$/i, ""));
        link.href = "#";
        link.addEventListener("click", (e) => {
          e.preventDefault();
          app.workspace.openLinkText(model.settings.output, sourcePath);
        });
        row("Output", link);
      } else {
        row("Output", text("not set", "cwt-value is-missing"));
      }
      row("Trigger", text(`${model.settings.trigger} \u00B7 new day at ${plugin.settings.rolloverTime}`));
      row("Anchor", text(model.settings.anchor + (/^\s*anchor\s*:/im.test(source) ? "" : " (plugin default)")));

      const chips = el("span", "cwt-chips");
      for (const list of model.lists) {
        const invalid = list.errors.length > 0;
        const chip = el("span", `cwt-chip${invalid ? " is-error" : ""}`, `${list.heading}${list.tag ? ` \u2192 ${list.tag}` : ""} \u00B7 ${list.tasks.length}`);
        chip.title = invalid ? list.errors.join("\n") : `${list.tasks.length} task(s)`;
        chips.appendChild(chip);
      }
      if (!model.lists.length) chips.appendChild(text("no ###### headings yet", "cwt-value is-missing"));
      row(`Lists (${model.lists.length})`, chips);

      const last = plugin.state && plugin.state[`trigger:${sourcePath}`];
      row("Last run", text(last && last.periodKey ? last.periodKey : "not yet"));
      card.appendChild(grid);
    }

    const shown = [...problems, ...(model ? model.warnings.map((w) => w.replace(/^.*? \u203A /, "")) : [])];
    if (shown.length) {
      const box = el("div", `cwt-problems${bad ? "" : " is-soft"}`);
      shown.forEach((p) => box.appendChild(el("div", "", p)));
      card.appendChild(box);
    }

    this.containerEl.textContent = "";
    this.containerEl.appendChild(card);
  }
}

module.exports = { TaskFileBlock };
