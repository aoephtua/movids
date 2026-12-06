# movids

[![npm](https://img.shields.io/npm/v/movids)](https://www.npmjs.com/package/movids)
![npm](https://img.shields.io/npm/dw/movids?label=↓)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/aoephtua/movids/blob/master/LICENSE)

Node.js command line tool and library for fetching records of IP cameras by motion detection.

Detected motion records are fetched over HTTP requests. Corresponding video recordings can be downloaded, transferred and converted using [ipcamsd](https://www.npmjs.com/package/ipcamsd).

## Installation

```bash
npm install -g movids
```

## Usage

### Command

Fetches and processes motion records from the selected API instance.

**Legacy API (default):**

```bash
movids --start-date today --start-time 0000 --end-date today --end-time 2359
```

**Marked API:**

```bash
movids --instance marked
```

The `marked` instance retrieves all records matching the `marked` filter, regardless of date or time.

### General Options

```text
Options:
  -v, --version                            output the version number
  --instance <name>                        API instance (legacy, marked) (default: "legacy")
  --start-date <yyyymmdd|today|yesterday>  start date of records
  --start-time <hhmm>                      start time of records
  --end-date <yyyymmdd|today|yesterday>    end date of records
  --end-time <hhmm>                        end time of records
  --no-snapshots                           skip fetching snapshots
  --no-videos                              skip fetching videos
  -h, --help                               display help for command
```

### Instance Selection

Two API instances are supported:

| Instance | Description | Time parameters |
|---|---|---|
| `legacy` | Fetches motion records within a specified date and time range. | Required |
| `marked` | Fetches all marked motion records. | Not required |

If no instance is specified, `legacy` is selected.

Snapshots are only supported by the `legacy` instance. Video recordings are processed using the same camera configuration for both instances.

### Configuration

The configuration is defined in `config.mjs`. For example:

```js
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
                        beforeMinutes: 3,
                        afterMinutes: 2,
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
            password: 'your-password'
        }, {
            host: '192.0.2.21',
            username: 'admin',
            password: 'your-password'
        }],
        minutesIfEndDateIsNull: 3
    },
    format: {
        date: 'YYYYMMDD',
        time: 'HHmmss'
    }
};
```

#### REST API instances

Each instance defines its own:

- `name`: Instance identifier used by `--instance`.
- `baseUrl`: Base URL of the REST API.
- `endpoints`: API endpoint definitions.
- `motions`: Field mappings, query parameters and optional snapshot configuration.

The `keys` property maps the API response fields to the motion start and end dates.

The `snapshots` property is optional. If present, snapshots can be downloaded using the configured path and identifiers.

#### Camera configuration

The `ipcamsd` configuration is shared by all API instances.

- `cameras`: Camera connection and authentication details.
- `minutesIfEndDateIsNull`: Default recording duration when a motion has no end date.

#### Output formats

The `format` configuration defines the date and time formats passed to `ipcamsd`.

## License

This project is licensed under [MIT](https://github.com/aoephtua/movids/blob/master/LICENSE).
