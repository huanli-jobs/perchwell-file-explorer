'use client';

import { MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDebounce } from '../hooks/useDebounce';
import { FolderNode, TreeNode } from '../../types/fileTree';

enum ArrowKeys {
  Left = 'ArrowLeft',
  Right = 'ArrowRight',
  Up = 'ArrowUp',
  Down = 'ArrowDown',
}

type VisibleNode = {
  node: TreeNode;
  depth: number;
};

const INDENT = 20;

export function FileExplorer() {
  const [tree, setTree] = useState<FolderNode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['root']));
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [keyword, setKeyword] = useState<string>('');
  // Remember if the tree was just clicked.
  // This is to tell apart between click and type-ahead when the `selectPath` changes.
  const [justClicked, setJustClicked] = useState<boolean>(false);
  const selectedNodeRef: MutableRefObject<HTMLButtonElement | null> = useRef<HTMLButtonElement | null>(null);
  const visibleNodes: VisibleNode[] = useMemo((): VisibleNode[] => tree ? flattenTree(tree, expanded) : [], [tree, expanded]);
  // The `key` is the path of a folder. Files are eliminated.
  // The `value` is the number of children under the folder.
  const folderStatsMap: Map<string, number> = useMemo(
    (): Map<string, number> => visibleNodes.reduce((map: Map<string, number>, visibleNode: VisibleNode): Map<string, number> => {
      const treeNode: TreeNode = visibleNode.node;

      if (treeNode.type === 'folder') {
        map.set(treeNode.path, treeNode.children.length);
      }

      return map;
    }, new Map<string, number>()),
    [visibleNodes]
  );
  const selectedNode: TreeNode | null = useMemo((): TreeNode | null => findNodeByPath(tree, selectedPath), [tree, selectedPath]);
  const handleKeyDown: (event: KeyboardEvent) => void = useCallback((event: KeyboardEvent): void => {
    const key: string = event.key;
    const charRegex: RegExp = /^[0-9A-Za-z_.-]$/;
    const arrowKeysRegex: RegExp = new RegExp(`^${Object.values(ArrowKeys).join('|')}$`);

    if (charRegex.test(key)) {
      setKeyword((prev: string): string => prev + key);
    }

    if (arrowKeysRegex.test(key)) {
      handleArrowKeys(key);
    }
  }, [tree, selectedPath, expanded, keyword]);

  // Clear the keyword if no input for 500 milliseconds.
  useDebounce(() => {
    setKeyword('');
  });

  useEffect(() => {
    if (keyword === '') {
      return;
    }

    setSelectedPath(findNodePathByNameWithKeyword());
  }, [keyword]);

  useEffect(() => {
    if (justClicked) {
      // The tree was just clicked so reset it.
      setJustClicked(false);
    } else {
      selectedNodeRef.current?.focus();
      selectedNodeRef.current?.scrollIntoView();
    }
  }, [selectedPath]);

  useEffect(() => {
    if (tree) {
      document.addEventListener('keydown', handleKeyDown);

      return () => {
        document.removeEventListener('keydown', handleKeyDown);
      }
    }
  }, [tree, handleKeyDown]);

  useEffect(() => {
    let cancelled = false;

    async function loadTree() {
      setLoading(true);
      try {
        const response = await fetch('/api/file-tree');
        if (!response.ok) {
          throw new Error(`Request failed with status ${ response.status }`);
        }
        const payload: FolderNode = await response.json();
        if (!cancelled) {
          setTree(payload);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unknown error');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadTree();

    return () => {
      cancelled = true;
    };
  }, []);

  const onNodeClick = (item: VisibleNode) => {
    const target: TreeNode = item.node;

    if (target.type === 'folder') {
      setExpanded((prev: Set<string>): Set<string> => {
        const newExpanded: Set<string> = new Set(prev);

        if (newExpanded.has(target.path)) {
          newExpanded.delete(target.path);
        } else {
          newExpanded.add(target.path);
        }

        return newExpanded;
      });
    }

    setSelectedPath(target.path);
    // Set `justClicked` to true to prevent unwanted scrolls in the tree
    setJustClicked(true);
  };

  return (
    <div className="file-explorer">
      <div className="file-explorer__tree">
        <header className="file-explorer__toolbar">
          <p className="file-explorer__hint">Type to find the file or folder.</p>
        </header>

        <div className="file-explorer__body" role="tree" aria-label="Project files">
          { loading && <p className="file-explorer__status">Loading file tree…</p> }
          { error && !loading && (
            <p className="file-explorer__status file-explorer__status--error">
              Failed to load files: { error }
            </p>
          ) }

          { !loading && !error && visibleNodes.length === 0 && (
            <p className="file-explorer__status">No files to display.</p>
          ) }

          { !loading &&
            !error &&
            visibleNodes.map((item) => {
              const { node, depth } = item;
              const isFolder = node.type === 'folder';
              const isExpanded = expanded.has(node.path);
              const isSelected = node.path === selectedPath;

              return (
                <button
                  key={ node.path }
                  type="button"
                  role="treeitem"
                  aria-expanded={ isFolder ? isExpanded : undefined }
                  ref={ isSelected ? selectedNodeRef : null }
                  className={ [
                    'file-explorer__node',
                    isFolder ? 'file-explorer__node--folder' : 'file-explorer__node--file',
                    isSelected ? 'file-explorer__node--selected' : ''
                  ]
                    .filter(Boolean)
                    .join(' ') }
                  style={ { paddingLeft: INDENT + depth * INDENT } }
                  onClick={ () => onNodeClick(item) }
                >
                  { isFolder ? (isExpanded ? '📂' : '📁') : '📄' } { node.name }
                </button>
              );
            }) }
        </div>
      </div>

      <aside className="file-explorer__details" aria-label="Selected item details">
        { selectedNode ? (
          <div>
            <h2 className="file-explorer__details-title">{ selectedNode.name }{ folderStatsMap.has(selectedNode.path) ?
              ` (${ folderStatsMap.get(selectedNode.path) })` :
              '' }</h2>
            <dl className="file-explorer__details-grid">
              <dt>Path</dt>
              <dd>{ selectedNode.path }</dd>
            </dl>
            <p className="file-explorer__next-step">
              Flesh this panel out with richer insights derived from the data source.
            </p>
          </div>
        ) : (
          <div className="file-explorer__placeholder">
            <h2>Select an item</h2>
            <p>Choose a file or folder from the tree to inspect its details.</p>
          </div>
        ) }
      </aside>
    </div>
  );

  function handleArrowKeys(key: string): void {
    switch (key) {
      case ArrowKeys.Left:
      case ArrowKeys.Right:
        if (selectedNode?.type === 'folder') {
          setExpanded((prev: Set<string>): Set<string> => {
            const newExpanded: Set<string> = new Set(prev);

            if (key === ArrowKeys.Left) {
              newExpanded.delete(selectedNode.path);
            } else {
              newExpanded.add(selectedNode.path);
            }

            return newExpanded;
          });
        }

        break;
      case ArrowKeys.Up:
      case ArrowKeys.Down:
        setSelectedPath(findNextPath(key === ArrowKeys.Up));
        break;
      default:
        break;
    }
  }

  function findNextPath(isKeyUp: boolean): string | null {
    if (selectedPath === null) {
      return tree?.path ?? null;
    }

    const currentNodeIndex: number = visibleNodes.findIndex((visibleNode: VisibleNode) => visibleNode.node.path === selectedPath);

    return visibleNodes[isKeyUp ? Math.max(0, currentNodeIndex - 1) : Math.min(visibleNodes.length - 1, currentNodeIndex + 1)].node.path;
  }

  function findNodePathByNameWithKeyword(): string | null {
    if (keyword === '') {
      return null;
    }

    const foundNode: VisibleNode | undefined = visibleNodes.find((visibleNode: VisibleNode) => visibleNode.node.name.toLowerCase()
      .startsWith(keyword.toLowerCase()));

    return foundNode?.node.path ?? null;
  }
}

function flattenTree(root: FolderNode, expanded: Set<string>): VisibleNode[] {
  const result: VisibleNode[] = [];

  const visit = (node: TreeNode, depth: number) => {
    result.push({ node, depth });

    if (node.type === 'folder' && expanded.has(node.path)) {
      const children = Array.isArray(node.children) ? node.children : [];
      children.forEach((child) => visit(child, depth + 1));
    }
  };

  visit(root, 0);

  return result;
}

function findNodeByPath(root: FolderNode | null, path: string | null): TreeNode | null {
  if (!root || !path) {
    return null;
  }

  if (root.path === path) {
    return root;
  }

  const stack: TreeNode[] = Array.isArray(root.children) ? [...root.children] : [];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }
    if (current.path === path) {
      return current;
    }
    if (current.type === 'folder' && Array.isArray(current.children)) {
      stack.push(...current.children);
    }
  }

  return null;
}
