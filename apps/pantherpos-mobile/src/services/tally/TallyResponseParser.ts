/**
 * Utility to parse Tally XML responses (Regex based for React Native)
 */
export const TallyResponseParser = {
    /**
     * Parse the STATUS and potential errors from Tally Response
     */
    parseResponseStatus: (xmlString: string) => {
        try {
            // Regex fallbacks for XML parsing without DOM
            const statusMatch = xmlString.match(/<STATUS>(\d+)<\/STATUS>/);
            const status = statusMatch ? parseInt(statusMatch[1]) : 0;

            const createdMatch = xmlString.match(/<CREATED>(\d+)<\/CREATED>/);
            const alteredMatch = xmlString.match(/<ALTERED>(\d+)<\/ALTERED>/);

            const createdCount = createdMatch ? parseInt(createdMatch[1]) : 0;
            const alteredCount = alteredMatch ? parseInt(alteredMatch[1]) : 0;

            const errors: string[] = [];
            const errorMatches = xmlString.match(/<LINEERROR>(.*?)<\/LINEERROR>/g);
            if (errorMatches) {
                errorMatches.forEach((m) => {
                    const text = m.replace(/<\/?LINEERROR>/g, '');
                    if (text) errors.push(text);
                });
            }

            const success = status === 1 || createdCount > 0 || alteredCount > 0;

            return {
                success: success && errors.length === 0,
                created: createdCount,
                altered: alteredCount,
                errors: errors,
            };
        } catch (e) {
            return { success: false, errors: ['XML Parsing Failed'] };
        }
    },

    /**
     * Parses list of Ledgers from Export Report
     */
    parseLedgerList: (xmlString: string) => {
        try {
            // Simplified regex parsing for list
            const result: any[] = [];
            const ledgerMatches = xmlString.match(
                /<LEDGER NAME="([^"]+)"[\s\S]*?<\/LEDGER>/g,
            );

            if (ledgerMatches) {
                ledgerMatches.forEach((ledgerBlock) => {
                    const nameMatch = ledgerBlock.match(/NAME="([^"]+)"/);
                    const parentMatch = ledgerBlock.match(/<PARENT>(.*?)<\/PARENT>/);
                    const balMatch = ledgerBlock.match(
                        /<OPENINGBALANCE>(.*?)<\/OPENINGBALANCE>/,
                    );

                    if (nameMatch) {
                        result.push({
                            name: nameMatch[1],
                            parent: parentMatch ? parentMatch[1] : '',
                            openingBalance: balMatch ? balMatch[1] : '',
                        });
                    }
                });
            }

            return result;
        } catch (e) {
            console.error('Failed to parse ledger list', e);
            return [];
        }
    },
};
