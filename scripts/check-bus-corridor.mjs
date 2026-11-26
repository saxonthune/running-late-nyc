// Run with the producer worktree's tsx executable to exercise its real v1 router.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {busNetwork,departures} from "../src/transit/bus.mjs";
import {chooseBusRides} from "../src/planner/journey.mjs";

const base=resolve(process.argv[2] ?? "../nyc-subwhere-bus-producer");
const source=path=>pathToFileURL(resolve(base,path));
const worker=(await import(source("packages/worker/src/index.ts"))).default;
const {root,stopBucket}=await import(source("packages/bus/src/schedule.ts"));
const fixture=JSON.parse(await readFile(source("packages/contract/fixtures/bus-corridor-v1.json")));
const prefix=root(fixture.networkVersion);
const network={schemaVersion:1,networkVersion:fixture.networkVersion,startDate:fixture.serviceDate,
  endDate:fixture.serviceDate,stopsUrl:prefix+"/curbs.json",shapesUrls:[]};
const assets={
  "/bus-data/catalog.json":[network],[network.stopsUrl]:[{stopId:"curb"},{stopId:"exit"}],
  [prefix+"/release.json"]:{...network,days:{[fixture.serviceDate]:["m:weekday"]},maxSeconds:90000},
  [prefix+"/stops-"+stopBucket("curb")+".json"]:{curb:["m-demo"]},
  [prefix+"/routes/m-demo.json"]:fixture.table,
};
const env={ASSETS:{fetch:async url=>url.pathname in assets ? Response.json(assets[url.pathname]):new Response(null,{status:404})}};
const read=async path=>{
  const url=new URL(path,"https://producer.example");
  if (url.pathname.endsWith("departures")) url.searchParams.set("limit","1");
  const res=await worker.fetch(new Request(url),env,{});
  assert.equal(res.status,200);return res.json();
};
const release=await busNetwork(fixture.curbArrival,read);
const walk={durationMs:120000};
for (const [after,id,door] of [[fixture.curbArrival,"catch",fixture.downstreamArrival+120000],
  [fixture.departure+1,"later",fixture.downstreamArrival+720000]]) {
  const rows=await departures(release.networkVersion,"curb",after,after+3600000,read);
  const [best]=chooseBusRides(rows,new Map([["exit",walk]]));
  assert.equal(best.row.tripId,id);assert.equal(best.end,door);
  console.log(best.row.tripKey,new Date(best.row.boarding.time).toISOString(),new Date(best.end).toISOString());
}
