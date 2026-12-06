// Copyright (c) 2023, Thorsten A. Weintz. All rights reserved.
// Licensed under the MIT license. See LICENSE in the project root for license information.

import nodeProcess from 'node:process';
import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import axios from 'axios';
import moment from 'moment';
import Ipcamsd from 'ipcamsd';
import config from './config.mjs';

/**
 * Initializes standard output (stdout).
 */
Ipcamsd.initStdOutput();

/**
 * Writes a message to the console.
 */
const log = console.log;

/**
 * Configuration values for REST API, cameras and date formats.
 */
const { restApi, ipcamsd, format } = config;

/**
 * Pads a value with leading zeros.
 *
 * @param {string|number} value Value to pad.
 * @param {number} len Total number of digits.
 * @returns {string} Padded value.
 */
function padWithZeros(value, len) {
    const cnt = (len + '').length;
    
    return (new Array(cnt).join('0') + value).slice(-cnt);
}

/**
 * Creates a Moment.js date from a command line value.
 *
 * @param {string} date Date in YYYYMMDD format or a relative date.
 * @returns {moment.Moment} Parsed date.
 * @throws {Error} If the date is missing or invalid.
 */
function getDate(date) {
    if (!date) {
        throw new Error('Date is required.');
    }

    switch (date.toLowerCase()) {
        case 'today':
            return moment();
        case 'yesterday':
            return moment().subtract(1, 'days');
        default: {
            const result = moment(date, 'YYYYMMDD', true);

            if (result.isValid()) {
                return result;
            }

            throw new Error(`Invalid date: ${date}`);
        }
    }
}

/**
 * Sets the time of a Moment.js date.
 *
 * @param {moment.Moment} date Date to modify.
 * @param {string} timeStr Time in the configured format.
 */
function setTime(date, timeStr) {
    if (timeStr && timeStr.length >= 1) {
        const time = moment(timeStr, format.time);

        date.set({
            hour: time.get('hour'),
            minute: time.get('minute'),
            second: 0
        });
    }
}

/**
 * Gets the start and end timestamps from command line options.
 *
 * @param {object} options Command line date and time options.
 * @returns {{start: number, end: number}} Start and end timestamps in milliseconds.
 */
function getTimes(options) {
    const startDate = getDate(options.startDate);
    const endDate = getDate(options.endDate);

    setTime(startDate, options.startTime);
    setTime(endDate, options.endTime);

    return { start: startDate.valueOf(), end: endDate.valueOf() };
}

/**
 * Builds the URL for fetching motions from an API instance.
 *
 * @param {object} instance API instance configuration.
 * @param {number} startTime Start timestamp in milliseconds.
 * @param {number} endTime End timestamp in milliseconds.
 * @returns {string} Full URL of the motions endpoint.
 */
function getMotionsUrl(instance, startTime, endTime) {
    const { baseUrl, endpoints } = instance;
    const { motions } = endpoints;

    const { keys: { date }, queryParams } = motions;

    const params = new URLSearchParams([
        ...Object.entries(queryParams || {})
    ]);

    if (instance.name === 'legacy') {
        params.append(date, `$gte;${startTime}`);
        params.append(date, `$lte;${endTime}`);
        params.append('limit', motions.limit);
    }

    return `${baseUrl}/${motions.path}?${params.toString()}`;
}

/**
 * Fetches motion records from an API instance.
 *
 * @param {object} instance API instance configuration.
 * @param {number} startTime Start timestamp in milliseconds.
 * @param {number} endTime End timestamp in milliseconds.
 * @returns {Promise<{count: number|null, data: Array}>} Motion count and records.
 */
async function getMotions(instance, startTime, endTime) {
    const { motions } = instance.endpoints;

    const url = getMotionsUrl(instance, startTime, endTime);
    const response = await axios.get(url);

    const data = response.data[motions.entries];

    return {
        count: motions.count ? response.data[motions.count] : null,
        data
    };
}

/**
 * Creates a directory if it does not already exist.
 *
 * @param {string} name Name of the directory.
 * @returns {string|undefined} Directory path or undefined if it already exists.
 */
function createDirectory(name) {
    let directoryName = `./${name}`;

    if (!fs.existsSync(directoryName)) {
        fs.mkdirSync(directoryName);

        return directoryName;
    }
}

/**
 * Gets camera property values with a default value if necessary.
 *
 * @param {Array<object>} cameras Camera configurations.
 * @param {string} key Camera property to retrieve.
 * @param {string} defaultValue Default value if the property is missing.
 * @returns {Array<string>} Camera property values.
 */
function getCameraValues(cameras, key, defaultValue) {
    return cameras
        .map(camera => camera[key] || defaultValue);
}

/**
 * Builds the authentication object required by ipcamsd.
 *
 * @param {Array<object>} cameras Camera configurations.
 * @returns {object} Authentication properties grouped by key.
 */
function getAuthenticationObject(cameras) {
    const auth = {};

    for (const camera of cameras) {
        for (const key of ['host', 'username', 'password', 'ssl']) {
            const target = `${key}s`;
            const value = camera[key];

            if (!auth[target]) auth[target] = [];

            if (value) {
                auth[target].push(value);
            }
        }
    }

    return auth;
}

/**
 * Executes the ipcamsd fetch command.
 *
 * @param {object} options Recording options including target directory and date/time range.
 */
async function execFetchCommand(options) {
    const { cameras } = ipcamsd;
    const firmwares = getCameraValues(cameras, 'firmware', 'hi3510');
    const auth = getAuthenticationObject(cameras);

    await new Ipcamsd().process('fetch', firmwares, auth, options);
}

/**
 * Gets the start and end dates of a motion record.
 *
 * @param {object} motions Motions endpoint configuration.
 * @param {object} motion Motion record.
 * @returns {{start: string, end: string|null}} Motion start and end dates.
 */
function getMotionDates(motions, motion) {
    const { keys: { date, endDate } } = motions;

    return {
        start: motion[date],
        end: motion[endDate]
    };
}

/**
 * Downloads snapshots associated with a motion record.
 *
 * @param {object} instance API instance configuration.
 * @param {string} directoryName Target directory for downloaded snapshots.
 * @param {object} motion Motion record containing snapshot information.
 * @returns {Promise<number|undefined>} Number of snapshots or undefined if unsupported.
 */
async function fetchSnapshots(instance, directoryName, motion) {
    const { baseUrl, endpoints: { motions } } = instance;
    const snapshots = motions.snapshots;

    if (snapshots) {
        const { [snapshots.key]: entries } = motion;
        const len = entries?.length;

        if (len) {
            log(chalk.green.bold('Snapshots'));

            for (let i = 0; i < len; i++) {
                const { [snapshots.id]: id, [snapshots.name]: name } = entries[i];
                const fileName = name || padWithZeros(i + 1, len);
                const fileNameWithExt = `${fileName}.${snapshots.ext}`;
                const fullName = path.join(directoryName, fileNameWithExt);
                const url = `${baseUrl}/${snapshots.getPath(id)}`;

                try {
                    const { data } = await axios.get(url, {
                        responseType: 'arraybuffer'
                    });

                    fs.writeFileSync(fullName, data);
                    log(`Downloaded file ${fileNameWithExt}`);
                } catch {
                    log(`Error while fetching file ${fileNameWithExt}`);
                }
            }
        }

        return len;
    }
}

/**
 * Fetches and processes video recordings for a given time range.
 *
 * @param {string} directoryName Target directory for downloaded recordings.
 * @param {moment.Moment} startDate Recording start date.
 * @param {moment.Moment} endDate Recording end date.
 */
async function fetchVideos(directoryName, startDate, endDate) {
    const options = {
        targetDirectory: directoryName,
        startDate: startDate.format(format.date),
        endDate: endDate.format(format.date),
        startTime: startDate.format(format.time),
        endTime: endDate.format(format.time)
    };

    await execFetchCommand(options);
}

/**
 * Downloads snapshots and video recordings associated with a motion record.
 *
 * @param {object} instance API instance configuration.
 * @param {object} motion Motion record to process.
 * @param {number} idx Zero-based index of the motion record.
 * @param {number} len Total number of motion records.
 */
async function fetchMedia(instance, motion, idx, len) {
    const { motions } = instance.endpoints;
    const dates = getMotionDates(motions, motion);

    const originalStartDate = moment(dates.start);

    const originalEndDate = dates.end
        ? moment(dates.end)
        : moment(dates.start).add(ipcamsd.minutesIfEndDateIsNull, 'minutes');

    const name = `${originalStartDate.format('YYYYMMDD_HHmmss')}_${originalEndDate.format('HHmmss')}`;

    const { beforeMinutes, afterMinutes } = motions;

    const startDate = originalStartDate.clone()
        .subtract(beforeMinutes ?? 0, 'minutes')
        .startOf('minute');

    const endDate = (
        afterMinutes !== undefined
            ? originalStartDate.clone().add(afterMinutes, 'minutes')
            : originalEndDate.clone()
    ).startOf('minute');

    log('');
    log(chalk.cyanBright.bold.underline(
        `${padWithZeros(idx + 1, len)}. ${name} (${instance.name})`
    ));

    const directoryName = createDirectory(`${instance.name}_${name}`);

    if (directoryName) {
        const opts = config.options;
        let snaps;

        if (opts.snapshots && motions.snapshots) {
            snaps = await fetchSnapshots(instance, directoryName, motion);
        }

        if (opts.videos) {
            if (snaps) log('');

            await fetchVideos(directoryName, startDate, endDate);
        }
    } else {
        log('No actions executed. Directory already exists.');
    }
}

/**
 * Fetches motion records and processes their associated media.
 *
 * @param {object} instance API instance configuration.
 */
async function fetchRecords(instance) {
    let times;

    if (instance.name === 'legacy') {
        times = getTimes(config.options);
    }

    let { count, data } = await getMotions(
        instance,
        times?.start,
        times?.end
    );

    const { motions } = instance.endpoints;

    if (Array.isArray(data)) {
        const len = data.length;

        if (motions.reverse) {
            data = data.reverse();
        }

        if (count !== null) {
            log(chalk.magentaBright(
                `${count} motion${count === 1 ? '' : 's'} found.`
            ));
        }

        for (let i = 0; i < len; i++) {
            await fetchMedia(instance, data[i], i, len);
        }
    }
}

/**
 * Processes command line options and executes the selected API instance.
 *
 * @param {object} options Command line options including instance, date/time range and media settings.
 */
export async function process(options) {
    config.options = options;

    const instance = restApi.instances.find(
        instance => instance.name === options.instance
    );

    if (!instance) {
        throw new Error(`Unknown API instance: ${options.instance}`);
    }

    log('');
    log(chalk.yellow.bold(`Processing endpoint: ${instance.name}`));

    try {
        await fetchRecords(instance);
    } catch (error) {
        log(chalk.red(
            `Error processing endpoint ${instance.name}: ${error.message}`
        ));

        nodeProcess.exitCode = 1;
    }
}
