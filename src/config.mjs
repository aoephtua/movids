// Copyright (c) 2024, Thorsten A. Weintz. All rights reserved.
// Licensed under the MIT license. See LICENSE in the project root for license information.

/**
 * Object with default configuration parameters.
 */
const config = {
    restApi: {
        instances: [
            {
                name: 'legacy',
                baseUrl: 'http://192.0.2.10:8000',
                endpoints: {
                    motions: {
                        path: 'api/motions',
                        count: 'count',
                        entries: 'data',
                        reverse: true,
                        keys: {
                            date: 'date',
                            endDate: 'endDate'
                        },
                        snapshots: {
                            key: 'snapshots',
                            id: '_id',
                            name: 'name',
                            getPath: id => `media/motion/snapshot/${id}`,
                            ext: 'jpg'
                        },
                        queryParams: {
                            device: 'your-device-id'
                        },
                        limit: 0
                    }
                }
            },
            {
                name: 'marked',
                baseUrl: 'http://192.0.2.10:8001',
                endpoints: {
                    motions: {
                        path: 'api/motions',
                        count: 'total',
                        entries: 'motions',
                        reverse: false,
                        beforeMinutes: 2,
                        afterMinutes: 1,
                        keys: {
                            date: 'started_at',
                            endDate: 'ended_at'
                        },
                        queryParams: {
                            page: 1,
                            limit: 99,
                            filter: 'marked',
                            sort_order: 'asc'
                        }
                    }
                }
            }
        ]
    },
    ipcamsd: {
        cameras: [{
            host: '192.0.2.20',
            username: 'admin',
            password: 'your-password',
            firmware: 'reolink'
        }, {
            host: '192.0.2.21',
            username: 'admin',
            password: 'your-password',
            firmware: 'hi3510'
        }],
        minutesIfEndDateIsNull: 3
    },
    format: {
        date: 'YYYYMMDD',
        time: 'HHmmss'
    }
};

/**
 * Exports config as default object.
 */
export default config;
