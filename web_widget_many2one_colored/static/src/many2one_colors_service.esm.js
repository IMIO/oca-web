/** @odoo-module */

import {Deferred} from "@web/core/utils/concurrency";
import {browser} from "@web/core/browser/browser";
import {registry} from "@web/core/registry";

export const NO_COLOR = 0;

export const many2oneColorsService = {
    dependencies: ["orm"],
    async: ["load"],
    start(env, {orm}) {
        let pending = new Map();

        async function readColors({model, colorField, deferreds}) {
            let records = [];
            try {
                // Search_read, not read: one deleted or unreadable record would fail
                // the whole batch.
                records = await orm.silent.searchRead(
                    model,
                    [["id", "in", [...deferreds.keys()]]],
                    [colorField],
                    {context: {active_test: false}}
                );
            } catch (error) {
                console.warn(`Colors of ${model} could not be loaded`, error);
            }
            const colors = new Map(
                records.map((record) => [record.id, record[colorField]])
            );
            for (const [id, deferred] of deferreds) {
                deferred.resolve(colors.get(id) || NO_COLOR);
            }
        }

        function flush() {
            const batches = pending;
            pending = new Map();
            for (const batch of batches.values()) {
                readColors(batch);
            }
        }

        return {
            load(model, colorField, id) {
                if (!pending.size) {
                    // A timer, not a microtask: a form and its sub-lists set up their
                    // fields over several microtasks and must still end up in the
                    // same request.
                    browser.setTimeout(flush);
                }
                const key = `${model}/${colorField}`;
                if (!pending.has(key)) {
                    pending.set(key, {model, colorField, deferreds: new Map()});
                }
                const {deferreds} = pending.get(key);
                if (!deferreds.has(id)) {
                    deferreds.set(id, new Deferred());
                }
                return deferreds.get(id);
            },
        };
    },
};

registry.category("services").add("many2one_colors", many2oneColorsService);
