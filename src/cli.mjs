#!/usr/bin/env node

// Copyright (c) 2023, Thorsten A. Weintz. All rights reserved.
// Licensed under the MIT license. See LICENSE in the project root for license information.

import { program } from 'commander';
import { process } from './lib.mjs';

program
    .name('movids')
    .version('2.5.0', '-v, --version')
    .option('--instance <name>', 'API instance (legacy, marked)', 'legacy')
    .option('--start-date <yyyymmdd|today|yesterday>', 'start date of records')
    .option('--start-time <hhmm>', 'start time of records')
    .option('--end-date <yyyymmdd|today|yesterday>', 'end date of records')
    .option('--end-time <hhmm>', 'end time of records')
    .option('--no-snapshots', 'skip fetching snapshots')
    .option('--no-videos', 'skip fetching videos')
    .parse();

const options = program.opts();

if (options.instance === 'legacy') {
    for (const key of ['startDate', 'startTime', 'endDate', 'endTime']) {
        if (!options[key]) {
            program.error(`Missing required option: --${key.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`);
        }
    }
}

await process(options);
