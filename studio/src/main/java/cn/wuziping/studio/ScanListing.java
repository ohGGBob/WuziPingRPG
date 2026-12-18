package cn.wuziping.studio;

import java.util.*;
import java.util.regex.Pattern;

/**
 * Two-pass directory listing used by the assistant file scan.
 * The cursor is walked once to count sizes, then rewound. An empty cursor's
 * move-to-first fails and leaves the position past the end; reading a row
 * there throws. Callers must not read a row unless the rewind succeeded.
 */
public final class ScanListing {
    /** Same value as DocumentsContract.Document.MIME_TYPE_DIR. Kept here so tests need no Android SDK. */
    public static final String DIRECTORY="vnd.android.document/directory";
    private static final Pattern TEMP=Pattern.compile("temp|tmp|cache|bak|old|残留",Pattern.CASE_INSENSITIVE);
    private static final int LIMIT=400;
    private static final long STALE=30L*86400000L;

    public interface Row {
        String documentId();
        String name();
        String mime();
        long size();
        long modified();
    }
    public interface Rows {
        boolean next();
        boolean first();
        Row current();
    }
    public static final class Item {
        public final String documentId,name,mime,reason;
        public final long size,modified;
        Item(String documentId,String name,String mime,long size,long modified,String reason){
            this.documentId=documentId;this.name=name;this.mime=mime;this.size=size;this.modified=modified;this.reason=reason;
        }
    }

    private ScanListing(){}

    public static List<Item> collect(Rows rows,long now){
        Map<Long,Integer> sizes=new HashMap<Long,Integer>();
        boolean saw=false;
        while(rows.next()){
            saw=true;
            long size=rows.current().size();
            if(size>0)sizes.put(size,sizes.containsKey(size)?sizes.get(size)+1:1);
        }
        List<Item> items=new ArrayList<Item>();
        if(!rows.first()){
            if(saw)throw new IllegalStateException("目录游标不能回到开头");
            return items;
        }
        do{
            if(items.size()>=LIMIT)break;
            Row row=rows.current();
            String name=row.name()==null?"":row.name();
            String mime=row.mime()==null?"":row.mime();
            long size=row.size(),modified=row.modified();
            String reason="保留";
            if(size==0&&!DIRECTORY.equals(mime))reason="空文件";
            else if(size>0&&sizes.get(size)!=null&&sizes.get(size)>1)reason="疑似重复（同尺寸，需人工核对）";
            else if(TEMP.matcher(name).find()&&modified>0&&now-modified>STALE)reason="超期临时文件（30 天以上）";
            items.add(new Item(row.documentId(),name,mime,size,modified,reason));
        }while(rows.next());
        return items;
    }
}
