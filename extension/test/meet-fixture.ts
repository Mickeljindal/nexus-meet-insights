/**
 * A stand-in for Google Meet's caption DOM.
 *
 * Class names here are deliberately obfuscated nonsense, mirroring what Meet
 * actually ships, so any selector that depends on them fails the harness. The
 * structural relationships (region + aria-label, avatar wrapper holding the
 * speaker name, utterance in a sibling wrapper, data-participant-id on tiles)
 * are the parts modelled faithfully, because those are what the probes rely on.
 */

export interface FixtureHandles {
  container: HTMLElement;
  /** Appends a new caption row and returns a setter for its growing text. */
  addRow: (speaker: string, initialText: string) => (text: string) => void;
  removeFirstRow: () => void;
  addTile: (id: string, name: string) => void;
  removeTile: (id: string) => void;
  openChatWith: (messages: number) => void;
  raiseHand: (name: string) => void;
}

export function buildMeetFixture(doc: Document): FixtureHandles {
  doc.body.innerHTML = "";

  const call = doc.createElement("div");
  call.innerHTML = `<button aria-label="Leave call"></button>`;
  doc.body.appendChild(call);

  const tiles = doc.createElement("div");
  tiles.className = "axUSnc";
  doc.body.appendChild(tiles);

  const container = doc.createElement("div");
  container.className = "a4cQT";
  container.setAttribute("role", "region");
  container.setAttribute("aria-label", "Captions");
  doc.body.appendChild(container);

  const captionToggle = doc.createElement("button");
  captionToggle.setAttribute("aria-label", "Turn off captions");
  doc.body.appendChild(captionToggle);

  return {
    container,

    addRow(speaker, initialText) {
      const row = doc.createElement("div");
      row.className = "nMcdL bj4p3b";

      // Avatar + speaker name share a wrapper...
      const head = doc.createElement("div");
      head.className = "KcIKyf jxFHg";
      const img = doc.createElement("img");
      img.className = "r6DyN";
      img.setAttribute("src", "https://lh3.googleusercontent.com/a/fixture");
      const name = doc.createElement("div");
      name.className = "zs7s8d jxFHg";
      name.textContent = speaker;
      head.appendChild(img);
      head.appendChild(name);

      // ...and the utterance lives in a sibling wrapper.
      const bodyWrap = doc.createElement("div");
      bodyWrap.className = "iTTPOb VbkSUe";
      const span = doc.createElement("span");
      span.textContent = initialText;
      bodyWrap.appendChild(span);

      row.appendChild(head);
      row.appendChild(bodyWrap);
      container.appendChild(row);

      return (text: string) => {
        span.textContent = text;
      };
    },

    removeFirstRow() {
      const first = container.firstElementChild;
      if (first) container.removeChild(first);
    },

    addTile(id, name) {
      const tile = doc.createElement("div");
      tile.setAttribute("data-participant-id", id);
      const label = doc.createElement("div");
      label.setAttribute("data-self-name", name);
      label.textContent = name;
      tile.appendChild(label);
      tiles.appendChild(tile);
    },

    removeTile(id) {
      const tile = tiles.querySelector(`[data-participant-id="${id}"]`);
      if (tile) tiles.removeChild(tile);
    },

    openChatWith(messages) {
      let region = doc.querySelector<HTMLElement>('div[role="region"][aria-label="Chat"]');
      if (!region) {
        region = doc.createElement("div");
        region.setAttribute("role", "region");
        region.setAttribute("aria-label", "Chat");
        doc.body.appendChild(region);
      }
      region.innerHTML = "";
      for (let i = 0; i < messages; i += 1) {
        const msg = doc.createElement("div");
        msg.setAttribute("data-message-id", `m${i}`);
        msg.textContent = `message ${i}`;
        region.appendChild(msg);
      }
    },

    raiseHand(name) {
      const marker = doc.createElement("div");
      marker.setAttribute("aria-label", `${name} has their hand raised`);
      doc.body.appendChild(marker);
      const toggle = doc.createElement("button");
      toggle.setAttribute("aria-label", "Lower hand");
      doc.body.appendChild(toggle);
    },
  };
}
