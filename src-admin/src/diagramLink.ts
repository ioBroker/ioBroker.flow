/**
 * A link to a stored diagram, e.g. from the tab "Usage" of an object in admin: `#tab-flow/<diagram id>` in the
 * address of admin, around the iframe of this tab (see `diagramLink` of the core).
 */

/** The window whose address holds the link: admin around the tab, or the tab itself when opened alone */
function linkWindow(): Window {
    try {
        // the parent is admin of the same origin; reading its address throws if it is not
        if (window.parent && window.parent !== window && window.parent.location.hash !== undefined) {
            return window.parent;
        }
    } catch {
        // another origin
    }
    return window;
}

/**
 * The diagram the address links to, null if there is none
 *
 * @returns e.g. `flow.0.diagrams.pv`
 */
export function readDiagramLink(): string | null {
    const [tab, id] = linkWindow().location.hash.replace(/^#/, '').split('/');
    if (tab !== 'tab-flow' || !id) {
        return null;
    }
    let decoded: string;
    try {
        decoded = decodeURIComponent(id);
    } catch {
        return null;
    }
    return /^flow\.\d+\.diagrams\.[a-z0-9_-]+$/i.test(decoded) ? decoded : null;
}

/** Remove the link from the address, so that a reload opens what the user selected since */
export function clearDiagramLink(): void {
    const win = linkWindow();
    try {
        // replaceState fires no "hashchange": admin stays on this tab
        win.history.replaceState(win.history.state, '', `${win.location.pathname}${win.location.search}#tab-flow`);
    } catch {
        // not allowed: the link stays
    }
}

/**
 * Call the handler when the address gets a new link while the tab is open
 *
 * @param handler called with the diagram
 * @returns the function that stops listening
 */
export function onDiagramLink(handler: (id: string) => void): () => void {
    const win = linkWindow();
    const listener = (): void => {
        const id = readDiagramLink();
        if (id) {
            handler(id);
        }
    };
    win.addEventListener('hashchange', listener);
    return () => win.removeEventListener('hashchange', listener);
}
