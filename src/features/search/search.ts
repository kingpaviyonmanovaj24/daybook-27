import { create } from 'zustand';
export const useSearch = create<{ open: boolean }>()(() => ({ open: false }));
export const openSearch = () => useSearch.setState({ open: true });
