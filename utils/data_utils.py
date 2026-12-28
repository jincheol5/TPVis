import codecs
import csv
import math
import pandas as pd
import numpy as np
from fastapi import UploadFile

class DataUtils:
    @staticmethod
    def convert_node_attr_to_df(node_attr:UploadFile,eventstream_df:pd.DataFrame)->pd.DataFrame:
        """원본 ID로 속성을 검증하고 누락된 노드는 마지막에 추가한다."""
        # Python 3.10의 SpooledTemporaryFile에는 TextIOWrapper가 요구하는 readable()이 없다.
        stream=codecs.iterdecode(iter(node_attr.file.readline,b""),"utf-8-sig")
        try:
            rows=csv.reader(stream,strict=True)
            names=[name.strip() for name in next(rows,[])]
            if not names or names[0]!="node_id":
                raise ValueError("The first column must be node_id.")
            if not all(names) or len(set(names))!=len(names):
                raise ValueError("Column names must be nonempty and unique.")
            if {"_id","dataset_name"}.intersection(names):
                raise ValueError("_id and dataset_name are reserved fields.")

            types=[kind.strip() for kind in next(rows,[])]
            converters={"int":int,"float":float,"str":str}
            if len(types)!=len(names) or any(kind not in converters for kind in types):
                raise ValueError("Row 2 must specify int, float or str for each column.")
            if types[0]!="int":
                raise ValueError("node_id must have type int.")

            remaining=set(eventstream_df["src"]).union(eventstream_df["dst"])
            records=[]
            for line,row in enumerate(rows,3):
                if len(row)!=len(names):
                    raise ValueError(f"Row {line} must have {len(names)} columns.")
                record=[]
                for name,kind,raw in zip(names,types,row):
                    if not raw.strip():
                        raise ValueError(f"Missing value at row {line}, column {name}.")
                    try:
                        value=converters[kind](raw)
                    except ValueError as e:
                        raise ValueError(f"Invalid {kind} at row {line}, column {name}.") from e
                    if kind=="float" and not math.isfinite(value):
                        raise ValueError(f"Non-finite float at row {line}, column {name}.")
                    if kind=="int" and not -(2**63)<=value<2**63:
                        raise ValueError(f"Integer outside int64 range at row {line}, column {name}.")
                    record.append(value)
                if record[0] not in remaining:
                    raise ValueError(f"Unknown or duplicate node_id at row {line}.")
                remaining.remove(record[0])
                records.append(record)

            for node_id in sorted(remaining):
                records.append([node_id]+[None]*(len(names)-1))
            # 숫자 속성의 None이 NaN으로 바뀌지 않도록 한다.
            return pd.DataFrame(records,columns=names,dtype=object)
        except (csv.Error,UnicodeDecodeError) as e:
            raise ValueError("Expected a UTF-8 CSV file.") from e
        finally:
            node_attr.file.seek(0)

    @staticmethod
    def preprocess_eventstream_df(eventstream_df:pd.DataFrame):
        """
        eventstream_df: [src,dst,t]
        - src
        - dst
        - t

        Return:
            eventstream_df
            node_map: 새 노드 ID로 인덱싱한 기존 노드 ID 리스트, 인덱스 0에는 0을 저장한다.
        """
        ### t 기준으로 오름차순 정렬
        eventstream_df=eventstream_df.sort_values(by="t",ascending=True,kind="stable")

        ### Remap node id to 1 ~ N
        used_nodes,inverse=np.unique(eventstream_df[["src","dst"]].to_numpy(),return_inverse=True)
        eventstream_df[["src","dst"]]=inverse.reshape(-1,2)+1
        node_map=[0,*used_nodes.tolist()]
        return eventstream_df,node_map

    @staticmethod
    def convert_node_attr_df_to_dict_list(
            node_attr_df:pd.DataFrame,
            node_map:list[int],
            dataset_name:str
        )->list[dict]:
        remap={original_id:i for i,original_id in enumerate(node_map[1:],1)}
        node_attr_list=node_attr_df.to_dict(orient="records")
        for record in node_attr_list:
            node_id=remap[record["node_id"]]
            record.update(_id=f"{dataset_name}_{node_id}",dataset_name=dataset_name,node_id=node_id)
        return node_attr_list

    @staticmethod
    def convert_eventstream_df_to_dict_list(eventstream_df:pd.DataFrame,dataset_name:str)->list[dict]:
        ### 중복 event 제거
        eventstream_df=eventstream_df.drop_duplicates(subset=["src","dst","t"],keep="first")
        return [
            {
                "_id":f"{dataset_name}_{src}|{dst}|{t}",
                "dataset_name":dataset_name,
                "src":src,
                "dst":dst,
                "t":t
            }
            for src,dst,t in eventstream_df[["src","dst","t"]].itertuples(index=False,name=None)
        ]
