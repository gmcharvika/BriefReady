import { createContext, useContext } from "react";
import { professional } from "./vocabulary";
export const Language = createContext(professional);
export const useWords = () => useContext(Language);
