import argparse
import csv
import os


DATASET_DIR_PATH=os.path.join("..","data","temporal_graph","SNAP")
TPVIS_DIR_PATH=os.path.join("..","data","TPVis","dataset")

def main(**kwargs):
    dataset_name=kwargs["dataset_name"]
    if dataset_name!="CollegeMsg":
        raise ValueError(f"Unsupported dataset: {dataset_name}")

    filename=f"{dataset_name}.txt"
    source=os.path.join(DATASET_DIR_PATH,dataset_name,filename)
    events=[]
    with open(source,encoding="utf-8-sig") as stream:
        for line_number,line in enumerate(stream,1):
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            try:
                src,dst,timestamp=map(int,line.split())
                if min(src,dst)<1 or not all(
                        -(2**63)<=value<2**63 for value in (src,dst,timestamp)
                    ):
                    raise ValueError
            except ValueError as error:
                raise ValueError(
                    f"{source}:{line_number}: expected two positive node IDs "
                    "and a Unix timestamp in seconds (int64)"
                ) from error
            events.append((src,dst,timestamp))
    if not events:
        raise ValueError(f"No events in {source}")
    # Preserve duplicate messages and the input order of equal timestamps.
    events.sort(key=lambda event: event[2])

    output_dir=os.path.join(TPVIS_DIR_PATH,dataset_name)
    os.makedirs(output_dir,exist_ok=True)
    output=os.path.join(output_dir,"eventstream.csv")
    with open(output,"w",encoding="utf-8",newline="") as stream:
        csv.writer(stream,lineterminator="\n").writerows(events)
    print(f"Saved {len(events):,} events to {output}")
    return output

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset_name",default="CollegeMsg",choices=["CollegeMsg"])
    main(**vars(parser.parse_args()))
