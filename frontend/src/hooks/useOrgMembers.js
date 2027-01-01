import { useEffect, useState } from 'react';
import { membersApi } from '../api/services';

export const useOrgMembers = (enabled = true) => {
  const [members, setMembers] = useState([]);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let active = true;
    membersApi
      .list()
      .then((data) => {
        if (active) {
          setMembers(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled]);

  return members;
};
