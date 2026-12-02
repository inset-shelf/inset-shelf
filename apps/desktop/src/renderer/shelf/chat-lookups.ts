import { createContext } from "react";

/** Whether main looks up chat titles and links, from the shelf's view: only then does a ChatGPT item kept by its title alone offer its thread. */
export const ChatLookups = createContext(false);
